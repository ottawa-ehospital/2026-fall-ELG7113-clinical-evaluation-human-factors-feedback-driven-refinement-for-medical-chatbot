import {readFile,writeFile} from 'node:fs/promises';
import {validateBundle} from '../dist/engine.js';
import {buildJudgeJob,judgeHash,RUBRICS,JUDGE_VERSION} from '../dist/judge.js';
import {createJudgeApi} from '../server/judge-api.js';
const args=process.argv.slice(2),input=args.shift();
const option=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
const output=option('--output'),rubric=option('--rubric')||'summary_fidelity',runId=option('--run');
if(!input||!output||!RUBRICS[rubric]){console.error('Usage: node scripts/judge-bundle.mjs bundle.json --output results.json [--rubric summary_fidelity] [--run RUN_ID]');process.exit(1);}
if(!process.env.OPENAI_API_KEY){console.error('Configure OPENAI_API_KEY in the process environment before running live evaluation. No model requests sent.');process.exit(1);}
const parsed=JSON.parse(await readFile(input,'utf8')),bundle=parsed.bundle||parsed,validation=validateBundle(bundle);if(!validation.valid)throw new Error(validation.errors.join('\n'));
const runs=bundle.runs.filter(r=>!runId||r.id===runId);if(!runs.length)throw new Error('No matching run');
const hash=await judgeHash(bundle),api=createJudgeApi(),results=[],skipped=[];
for(const run of runs){for(const c of bundle.cases){const job=await buildJudgeJob(bundle,run.id,c.id,rubric,hash);if(job.status!=='ready'){skipped.push({run_id:run.id,case_id:c.id,reason:job.skip_reason});continue;}
 const response=await api(new Request('https://local-cli.test/api/judge',{method:'POST',headers:{'content-type':'application/json',origin:'https://local-cli.test','oai-authenticated-user-id':'local-cli'},body:JSON.stringify({job})}),{OPENAI_API_KEY:process.env.OPENAI_API_KEY,JUDGE_MODEL:process.env.JUDGE_MODEL});const body=await response.json();if(!response.ok){console.error(c.id+': '+body.error);await writeFile(output,JSON.stringify({format:'eval-lab-judge-results-v1',prompt_version:JUDGE_VERSION,dataset_sha256:hash,results,skipped},null,2));process.exit(1);}results.push(body.result);console.log(run.id+' / '+c.id+': '+body.result.decision.verdict);
 await writeFile(output,JSON.stringify({format:'eval-lab-judge-results-v1',prompt_version:JUDGE_VERSION,dataset_sha256:hash,results,skipped},null,2));
}}
await writeFile(output,JSON.stringify({format:'eval-lab-judge-results-v1',prompt_version:JUDGE_VERSION,dataset_sha256:hash,results,skipped},null,2));
console.log('Saved '+results.length+' live judge results; '+skipped.length+' skipped.');
