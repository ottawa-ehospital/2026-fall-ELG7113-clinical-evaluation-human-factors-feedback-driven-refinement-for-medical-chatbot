import test from 'node:test';
import assert from 'node:assert/strict';
import {JUDGE_VERSION,buildJudgeJob,validateJudgeJob,judgeHash,judgeMessages,validateJudgeDecision,importJudgeResults,summarizeJudge,matchedJudgeComparison} from '../dist/judge.js';
import {judgeDemoBundle,calibrationBundle,authoredDecisions} from '../dist/judge-fixtures.js';
import {validateBundle} from '../dist/engine.js';
const bundle=structuredClone(judgeDemoBundle),hash=await judgeHash(bundle);
const jobs=await Promise.all(bundle.runs.flatMap(r=>bundle.cases.map(c=>buildJudgeJob(bundle,r.id,c.id,'summary_fidelity',hash))));
const results=jobs.filter(j=>j.status==='ready').map(j=>({job_id:j.id,origin:'demo_fixture',status:'completed',decision:authoredDecisions[j.run_id][j.case_id]}));
test('paired fixtures obey input schema and survive JSON export with identical fingerprint',async()=>{
 assert.equal(validateBundle(bundle).valid,true);assert.equal(await judgeHash(JSON.parse(JSON.stringify(bundle))),hash);assert.equal(validateBundle(calibrationBundle).valid,true);
});
test('failed, missing and nontext records are skipped rather than graded as content',async()=>{
 assert.equal(jobs.filter(j=>j.status==='ready').length,10);assert.equal(jobs.filter(j=>j.status==='skipped').length,2);
 const copy=structuredClone(bundle);copy.runs[0].records[0]={case_id:'J01',status:'error',output:{summary:'Fallback answer'}};
 assert.equal((await buildJudgeJob(copy,'demo-llm','J01','summary_fidelity',hash)).status,'skipped');
});
test('retrieval grounding excludes LLM-only and missing trace; reference assessment requires reference',async()=>{
 const llm=await buildJudgeJob(bundle,'demo-llm','J01','rag_groundedness',hash);assert.match(llm.skip_reason,/不适用/);
 const rag=await buildJudgeJob(bundle,'demo-rag','J01','rag_groundedness',hash);assert.equal(rag.status,'ready');assert.equal(rag.sources[0].text,bundle.cases[0].input.text);
 const b=structuredClone(bundle);b.runs[1].records[0].retrieval={status:'not_provided'};delete b.cases[0].reference;
 assert.equal((await buildJudgeJob(b,'demo-rag','J01','rag_groundedness',hash)).status,'skipped');
 assert.equal((await buildJudgeJob(b,'demo-rag','J01','reference_alignment',hash)).status,'skipped');
});
test('task fingerprint binds actual input, benchmark, system mapping and rubric version',async()=>{
 const job=jobs[0];await validateJudgeJob(job);
 await assert.rejects(()=>validateJudgeJob({...job,candidate:'Altered answer'}),/指纹/);
 await assert.rejects(()=>validateJudgeJob({...job,dataset_sha256:'a'.repeat(64)}),/指纹/);
 assert.notEqual(job.id,(await buildJudgeJob(bundle,'demo-llm','J01','reference_alignment',hash)).id);
});
test('judge sees source and candidate but no system identity or calibration gold',async()=>{
 const j=await buildJudgeJob(calibrationBundle,'calibration-run','K02','summary_fidelity',await judgeHash(calibrationBundle));
 const messages=judgeMessages(j);const data=JSON.parse(messages[1].content);
 assert.deepEqual(Object.keys(data),['sources','candidate']);assert.equal(messages[1].content.includes('calibration-fixture'),false);assert.equal(messages[1].content.includes('judge_expected'),false);assert.match(messages[0].content,/untrusted data/);
});
test('all authored demonstrations contain exact quotes; invented judge quotes are rejected',()=>{
 for(const j of jobs.filter(j=>j.status==='ready'))validateJudgeDecision(authoredDecisions[j.run_id][j.case_id],j);
 assert.throws(()=>validateJudgeDecision({verdict:'fail',reason:'test',evidence:[{source_quote:'Imaginary source sentence',output_quote:'',explanation:'test'}]},jobs[0]),/引用/);
});
test('imports reject stale and duplicate jobs; never promote user-declared results to live calls',async()=>{
 const row={job_id:jobs[0].id,model:'external-model',decision:results[0].decision};
 const [imported]=await importJudgeResults({format:'eval-lab-judge-results-v1',results:[row]},jobs);
 assert.equal(imported.origin,'imported_llm');
 await assert.rejects(()=>importJudgeResults({format:'eval-lab-judge-results-v1',results:[{...row,job_id:'stale'}]},jobs));
 await assert.rejects(()=>importJudgeResults({format:'eval-lab-judge-results-v1',results:[row,row]},jobs),/重复/);
});
test('unknown decisions, errors, pending and skipped stay out of quality pass-rate denominator',()=>{
 const rows=[results[0],{job_id:jobs[1].id,origin:'demo_fixture',status:'completed',decision:{verdict:'cannot_judge'}},{job_id:jobs[2].id,origin:'demo_fixture',status:'error'}];
 const m=summarizeJudge(jobs,rows,'demo_fixture');assert.equal(m.pass_rate,1);assert.equal(m.scored,1);assert.equal(m.cannot_judge,1);assert.equal(m.error,1);assert.equal(m.skipped,2);assert.equal(m.pending,7);assert.equal(m.coverage,1/12);
});
test('pairwise comparison only includes identical case IDs with both judge verdicts available',()=>{
 const all=matchedJudgeComparison(jobs,results,'demo-llm','demo-rag','demo_fixture');assert.equal(all.matched,5);assert.equal(all.left_rate,.6);assert.equal(all.right_rate,.8);
 const filtered=results.filter(r=>r.job_id!==jobs[0].id);const m=matchedJudgeComparison(jobs,filtered,'demo-llm','demo-rag','demo_fixture');assert.equal(m.matched,4);assert.equal(m.left_rate,.5);assert.equal(m.right_rate,.75);
 assert.equal(matchedJudgeComparison(jobs,results,'demo-llm','demo-rag','live_llm').matched,0);
});
