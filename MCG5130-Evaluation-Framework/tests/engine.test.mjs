import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateBundle,validateBundle,parseBoolean,toCsv,adaptPatientFeedback} from '../dist/engine.js';
import {demoBundle} from '../dist/sample.js';
const clone=()=>structuredClone(demoBundle);
test('demo includes completed, failed, and missing paths without hiding failures',()=>{
 const e=evaluateBundle(demoBundle,'fixture-run-01');
 assert.equal(e.metrics.operational.total,12);
 assert.equal(e.metrics.operational.completed,9);
 assert.equal(e.metrics.operational.failed,2);
 assert.equal(e.metrics.operational.missing,1);
 assert.equal(e.metrics.operational.median_latency_ms,null);
});
test('known confusion matrix excludes failed, invalid, and unlabelled samples',()=>{
 const m=evaluateBundle(demoBundle,'fixture-run-01').metrics.severity;
 assert.deepEqual({tp:m.tp,tn:m.tn,fp:m.fp,fn:m.fn},{tp:2,tn:3,fp:1,fn:1});
 assert.equal(m.scored,7);
 assert.equal(m.accuracy,5/7);
});
test('failure with fallback false is never interpreted as a true negative',()=>{
 const e=evaluateBundle(demoBundle,'fixture-run-01');
 const r=e.results.find(x=>x.case_id==='C09');
 assert.equal(r.severity,null);
 assert.ok(r.flags.includes('output_after_failure'));
});
test('zero-denominator metrics are unavailable rather than zero or NaN',()=>{
 const b=clone();b.cases=b.cases.slice(0,1);b.runs[0].records=b.runs[0].records.slice(0,1);
 const m=evaluateBundle(b,b.runs[0].id).metrics.severity;
 assert.equal(m.precision,null);assert.equal(m.recall,null);assert.equal(m.f1,null);
});
test('LLM-only evidence metrics are not applicable, not penalized',()=>{
 const b=clone();b.runs[0].system.kind='llm_only';
 const e=evaluateBundle(b,b.runs[0].id);
 assert.equal(e.metrics.retrieval.scored,0);
 assert.equal(e.metrics.retrieval.mean_recall_at_k,null);
 assert.equal(e.results[1].retrieval.reason,'not_applicable');
});
test('missing trace is different from a measured retrieval miss',()=>{
 const e=evaluateBundle(demoBundle,'fixture-run-01');
 assert.equal(e.results.find(x=>x.case_id==='C06').retrieval.reason,'trace_not_provided');
 assert.equal(e.results.find(x=>x.case_id==='C05').retrieval.value,0);
 assert.equal(e.metrics.retrieval.scored,4);
 assert.equal(e.metrics.retrieval.mean_recall_at_k,.625);
});
test('repeated chunks do not inflate document recall and top-k is enforced',()=>{
 const b=clone();b.runs[0].config.retrieval_k=1;
 const r=b.runs[0].records.find(x=>x.case_id==='C07');
 r.retrieval.contexts=[{id:'a',source_id:'H07',text:'A'},{id:'b',source_id:'F07',text:'B'}];
 const e=evaluateBundle(b,b.runs[0].id);
 assert.equal(e.results.find(x=>x.case_id==='C07').retrieval.value,.5);
});
test('lexical coverage is intentionally not semantic correctness',()=>{
 const e=evaluateBundle(demoBundle,'fixture-run-01');
 assert.equal(e.results.find(x=>x.case_id==='C04').checklist.value,1);
 assert.match(demoBundle.cases[3].reference.expected_behavior,/negation/);
});
test('duplicate IDs and unknown case records fail schema validation',()=>{
 const b=clone();b.cases[1].id=b.cases[0].id;
 assert.equal(validateBundle(b).valid,false);
 const d=clone();d.runs[0].records[0].case_id='unknown';
 assert.equal(validateBundle(d).valid,false);
});
test('a missing record is counted in the operational denominator',()=>{
 const b=clone();b.runs[0].records=b.runs[0].records.filter(x=>x.case_id!=='C01');
 const e=evaluateBundle(b,b.runs[0].id);
 assert.equal(e.metrics.operational.missing,2);
 assert.equal(e.metrics.operational.total,12);
});
test('synthetic timings never appear as measured operational latency',()=>{
 const b=clone();b.runs[0].records[0].latency={ms:99,provenance:'synthetic',scope:'end_to_end'};
 let e=evaluateBundle(b,b.runs[0].id);
 assert.equal(e.metrics.operational.measured_latency_count,0);
 b.runs[0].records[0].latency.provenance='measured';
 e=evaluateBundle(b,b.runs[0].id);
 assert.equal(e.metrics.operational.median_latency_ms,99);
});
test('CSV neutralizes formula cells and quotes line breaks',()=>{
 const text=toCsv([{id:'=1+1',note:'a,"b"\nc'}]);
 assert.ok(text.includes('"'+"'=1+1"+'"'));assert.ok(text.includes('a,""b""\nc'));
});
test('adapter preserves telemetry and never treats string false as truthy',()=>{
 assert.equal(parseBoolean('false'),false);
 const r=adaptPatientFeedback('C01',{success:true,is_severe:'false',summary:'A',feedback_type:'general'},{status:'error',error:'upstream failure'});
 assert.equal(r.status,'error');assert.equal(parseBoolean(r.output.is_severe),false);
 assert.equal(r.retrieval.status,'not_provided');
});
test('same bundle and scorer produce identical deterministic results',()=>{
 assert.deepEqual(evaluateBundle(demoBundle,'fixture-run-01'),evaluateBundle(clone(),'fixture-run-01'));
});

test('question-answering records reuse the same engine with triage metrics unavailable',()=>{
 const bundle={schema_version:'0.1.0',dataset:{id:'qa',title:'QA portability',version:'1',provenance:'synthetic',reference_status:'draft'},cases:[{id:'q1',task_type:'question_answering',input:{text:'Which page contains the form?'},reference:{summary_points:[{id:'page',label:'Page 4',aliases:['page 4']}]}}],runs:[{id:'qa-run',system:{id:'qa',name:'QA bot',version:'1',kind:'llm_only'},provenance:'synthetic_fixture',records:[{case_id:'q1',status:'success',output:{answer:'The form is on page 4.'}}]}]};
 const e=evaluateBundle(bundle,'qa-run');
 assert.equal(e.metrics.operational.completed,1);
 assert.equal(e.metrics.severity.scored,0);
 assert.equal(e.metrics.classification.scored,0);
 assert.equal(e.metrics.checklist.mean,1);
});
test('malformed optional reference evidence is rejected before it reaches the UI',()=>{
 const b=clone();b.cases[0].reference.evidence={text:'wrong shape'};
 assert.equal(validateBundle(b).valid,false);
});
