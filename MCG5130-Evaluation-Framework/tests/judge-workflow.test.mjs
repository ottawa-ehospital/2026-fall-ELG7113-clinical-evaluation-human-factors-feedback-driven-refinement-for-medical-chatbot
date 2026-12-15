import test from 'node:test';
import assert from 'node:assert/strict';
import {createJudgeController} from '../dist/judge-view.js';
import {judgeDemoBundle,authoredDecisions} from '../dist/judge-fixtures.js';
import {judgeHash,JUDGE_VERSION} from '../dist/judge.js';
const bundle=JSON.parse(JSON.stringify(judgeDemoBundle)),hash=await judgeHash(bundle),model='gpt-5.4-mini-2026-03-17';
function harness(fetchImpl){const memory=new Map();globalThis.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};globalThis.fetch=fetchImpl;const notices=[];const controller=createJudgeController({getBundle:()=>bundle,getHash:()=>hash,render:()=>{},toast:message=>notices.push(message),download:()=>{},loadBundle:()=>{throw new Error('Not used');}});return {controller,notices};}
test('complete browser controller workflow calls each eligible job once, resumes and restores export as declared imports',async()=>{
 let calls=0;const {controller}=harness(async(url,options)=>{if(url.endsWith('/config'))return Response.json({configured:true,model});calls++;const job=JSON.parse(options.body).job;return Response.json({result:{job_id:job.id,run_id:job.run_id,case_id:job.case_id,rubric_id:job.rubric_id,rubric_version:job.rubric_version,origin:'live_llm',status:'completed',decision:authoredDecisions[job.run_id][job.case_id],model,requested_model:model,prompt_version:JUDGE_VERSION,temperature:0}});});
 await controller.sync();await controller.refreshConfig();await controller.change({target:{id:'judge-allow',checked:true}});await controller.action('judge-run',{});
 assert.equal(calls,10);assert.equal(controller.isBusy(),false);const exported=controller.exportState();assert.equal(exported.results.length,10);assert.equal(exported.results.every(r=>r.origin==='live_llm'),true);assert.match(controller.render(),/60.0%/);assert.match(controller.render(),/80.0%/);assert.match(controller.render(),/共同可判定 5/);
 await controller.change({target:{id:'judge-allow',checked:true}});await controller.action('judge-run',{});assert.equal(calls,10,'completed records are not charged again by a repeated batch');
 await controller.sync(exported);assert.equal(controller.exportState().results.filter(r=>r.origin==='imported_llm').length,10);
});
test('authentication or quota failure stops the queue; errors do not become fail verdicts',async()=>{
 let calls=0;const {controller}=harness(async(url)=>{if(url.endsWith('/config'))return Response.json({configured:true,model});calls++;return Response.json({error:'Quota exhausted',code:'provider_rate_limit'},{status:502});});
 await controller.sync();await controller.refreshConfig();await controller.change({target:{id:'judge-allow',checked:true}});await controller.action('judge-run',{});
 assert.equal(calls,1);const rows=controller.exportState().results;assert.equal(rows.length,1);assert.equal(rows[0].status,'error');assert.equal(rows[0].decision,undefined);assert.match(controller.render(),/已停止后续请求/);
});
