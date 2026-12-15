import test from 'node:test';
import assert from 'node:assert/strict';
import {createJudgeApi} from '../server/judge-api.js';
import {buildJudgeJob,judgeHash,JUDGE_VERSION} from '../dist/judge.js';
import {judgeDemoBundle,authoredDecisions} from '../dist/judge-fixtures.js';
const job=await buildJudgeJob(judgeDemoBundle,'demo-llm','J02','summary_fidelity',await judgeHash(judgeDemoBundle));
const decision=authoredDecisions['demo-llm'].J02;
const request=(overrides={})=>new Request('https://evaluation.test/api/judge',{method:'POST',headers:{'content-type':'application/json','origin':'https://evaluation.test','oai-authenticated-user-id':'test-owner',...overrides.headers},body:JSON.stringify({job:overrides.job||job})});
const success=(value=decision)=>new Response(JSON.stringify({id:'test-response',status:'completed',model:'gpt-5.4-mini-2026-03-17',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]}],usage:{input_tokens:123,output_tokens:99}}),{status:200});
test('config exposes only readiness and chosen model, never a key',async()=>{
 const api=createJudgeApi();const response=await api(new Request('https://evaluation.test/api/judge/config'),{OPENAI_API_KEY:'server-only-test-secret'});const text=await response.text();assert.equal(text.includes('server-only-test-secret'),false);assert.equal(JSON.parse(text).configured,true);
});
test('missing key, missing identity and cross-origin requests cannot trigger model calls',async()=>{
 let calls=0;const api=createJudgeApi({fetchImpl:async()=>{calls++;return success();}});
 assert.equal((await api(request(),{})).status,503);
 assert.equal((await api(request({headers:{'oai-authenticated-user-id':''}}),{OPENAI_API_KEY:'test'})).status,401);
 assert.equal((await api(request({headers:{origin:'https://attacker.test'}}),{OPENAI_API_KEY:'test'})).status,403);
 assert.equal(calls,0);
});
test('live route sends a structured, non-stored request and records actual provenance and model',async()=>{
 let outgoing;const api=createJudgeApi({fetchImpl:async(url,options)=>{outgoing={url,options,body:JSON.parse(options.body)};return success();}});
 const response=await api(request(),{OPENAI_API_KEY:'test-secret'});assert.equal(response.status,200);
 const body=await response.json();assert.equal(body.result.origin,'live_llm');assert.equal(body.result.decision.verdict,'fail');assert.equal(body.result.job_id,job.id);assert.equal(body.result.prompt_version,JUDGE_VERSION);assert.equal(body.result.usage.input_tokens,123);
 assert.equal(outgoing.url,'https://api.openai.com/v1/responses');assert.equal(outgoing.body.text.format.strict,true);assert.equal(outgoing.body.store,false);assert.equal(outgoing.body.temperature,undefined);assert.equal(outgoing.body.reasoning.effort,'none');assert.equal(JSON.stringify(body).includes('test-secret'),false);
});
test('tampered jobs fail before upstream call',async()=>{
 let calls=0;const api=createJudgeApi({fetchImpl:async()=>{calls++;return success();}});
 assert.equal((await api(request({job:{...job,candidate:'tampered'}}),{OPENAI_API_KEY:'test'})).status,400);assert.equal(calls,0);
});
test('invalid quotes and non-completed responses are runtime errors, never a fail verdict',async()=>{
 const invalid={...decision,evidence:[{source_quote:'Made up',output_quote:'',explanation:'not real'}]};const api=createJudgeApi({fetchImpl:async()=>success(invalid)});
 const bad=await api(request(),{OPENAI_API_KEY:'test'});assert.equal(bad.status,502);const data=await bad.json();assert.equal(data.code,'invalid_judge_output');assert.equal(data.result,undefined);
 const partial=createJudgeApi({fetchImpl:async()=>new Response(JSON.stringify({status:'incomplete',output:[]}))});assert.equal((await (await partial(request(),{OPENAI_API_KEY:'test'})).json()).code,'incomplete_response');
});
test('provider errors and network errors are sanitized and stay outside quality scoring',async()=>{
 for(const status of [401,429,500]){const api=createJudgeApi({fetchImpl:async()=>new Response('Sensitive upstream diagnostic',{status})});const r=await api(request(),{OPENAI_API_KEY:'test'});assert.equal(r.status,502);assert.equal((await r.text()).includes('Sensitive'),false);}
 const api=createJudgeApi({fetchImpl:async()=>{throw new Error('Untrusted endpoint details');}});assert.equal((await (await api(request(),{OPENAI_API_KEY:'test'})).json()).code,'connection_error');
});
test('model refusals are not converted into negative grades',async()=>{
 const api=createJudgeApi({fetchImpl:async()=>new Response(JSON.stringify({status:'completed',output:[{content:[{type:'refusal',refusal:'No'}]}]}))});const body=await (await api(request(),{OPENAI_API_KEY:'test'})).json();assert.equal(body.code,'model_refusal');assert.equal(body.result,undefined);
});
