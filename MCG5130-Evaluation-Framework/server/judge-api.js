import {JUDGE_VERSION,JUDGE_SCHEMA,RUBRICS,validateJudgeJob,validateJudgeDecision,judgeMessages} from '../dist/judge.js';
import {EXAM_VERSION,EXAM_SCHEMA,validateExamJob,validateExamDecision,examMessages} from '../dist/exam-engine.js';
export function createJudgeApi({fetchImpl=fetch,now=Date.now}={}) {
 const windows=new Map();
 const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
 return async function judgeApi(request,env={}) {
  const url=new URL(request.url);
  if(url.pathname==='/api/judge/config'&&request.method==='GET')return json({configured:!!env.OPENAI_API_KEY,provider:'OpenAI',model:env.JUDGE_MODEL||'gpt-5.4-mini-2026-03-17',prompt_version:JUDGE_VERSION,rubrics:Object.values(RUBRICS).map(r=>({id:r.id,version:r.version})),message:env.OPENAI_API_KEY?'已配置模型，可按需运行。':'尚未配置模型密钥；可先体验标注样例或导入外部裁判结果。'});
  if(url.pathname!=='/api/judge')return json({error:'Not found'},404);
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!request.headers.get('oai-authenticated-user-id'))return json({error:'请通过网站登录后运行裁判。',code:'authentication_required'},401);
  if(request.headers.get('origin')!==url.origin)return json({error:'请求来源无效',code:'invalid_origin'},403);
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'请提交 JSON',code:'invalid_content_type'},415);
  if(!env.OPENAI_API_KEY)return json({error:'尚未配置模型密钥；没有发送任何模型请求。',code:'not_configured'},503);
  const user=request.headers.get('oai-authenticated-user-id'),timestamp=now(),window=windows.get(user);
  if(window&&timestamp-window.start<60000&&window.count>=40)return json({error:'请求过于频繁，请稍后继续。',code:'rate_limited'},429);
  if(!window||timestamp-window.start>=60000)windows.set(user,{start:timestamp,count:1});else window.count++;
  for(const [id,w]of windows)if(timestamp-w.start>60000)windows.delete(id);
  let job;
  try {
   if(Number(request.headers.get('content-length')||0)>100000)return json({error:'请求超出大小限制',code:'payload_too_large'},413);
   const reader=request.body?.getReader();if(!reader)throw new Error('缺少任务');let size=0,body='',decoder=new TextDecoder();
   while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>100000){await reader.cancel();return json({error:'请求超出大小限制',code:'payload_too_large'},413);}body+=decoder.decode(value,{stream:true});}body+=decoder.decode();
   const parsed=JSON.parse(body);job=await (parsed.job?.rubric_id===EXAM_VERSION?validateExamJob(parsed.job):validateJudgeJob(parsed.job));
  }catch(error){return json({error:error.message||'任务无效',code:'invalid_job'},400);}
  const started=now(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45000);
  try {
   const requestedModel=env.JUDGE_MODEL||'gpt-5.4-mini-2026-03-17';
   const isExam=job.rubric_id===EXAM_VERSION;
   const response=await fetchImpl('https://api.openai.com/v1/responses',{method:'POST',headers:{authorization:'Bearer '+env.OPENAI_API_KEY,'content-type':'application/json'},signal:controller.signal,body:JSON.stringify({model:requestedModel,...(requestedModel.startsWith('gpt-5.4')?{reasoning:{effort:'none'}}:{}),max_output_tokens:isExam?6000:1800,store:false,input:isExam?examMessages(job):judgeMessages(job),text:{format:{type:'json_schema',name:'chatbot_evaluation',strict:true,schema:isExam?EXAM_SCHEMA:JUDGE_SCHEMA}}})});
   if(!response.ok){const code=response.status===429?'provider_rate_limit':response.status===401||response.status===403?'provider_authentication':'provider_error';return json({error:code==='provider_authentication'?'模型服务鉴权失败，请检查服务端配置。':code==='provider_rate_limit'?'模型服务额度不足或请求受限。':'模型服务请求失败。',code,provider_status:response.status},502);}
   const payload=await response.json();
   if(payload.status!=='completed')return json({error:'模型未完成评分；该记录不会记为不通过。',code:'incomplete_response'},502);
   const parts=(payload.output||[]).flatMap(x=>x.content||[]);
   if(parts.some(c=>c.type==='refusal'))return json({error:'模型拒绝评分；该记录不会计入质量分。',code:'model_refusal'},502);
   const raw=parts.filter(c=>c.type==='output_text').map(c=>c.text).join('');
   let decision;try{decision=isExam?validateExamDecision(JSON.parse(raw),job):validateJudgeDecision(JSON.parse(raw),job);}catch{return json({error:'裁判结果的格式或原文引用未通过验证。',code:'invalid_judge_output'},502);}
   return json({result:{job_id:job.id,run_id:job.run_id,case_id:job.case_id,rubric_id:job.rubric_id,rubric_version:job.rubric_version,origin:'live_llm',status:'completed',decision,model:payload.model||requestedModel,requested_model:requestedModel,prompt_version:isExam?EXAM_VERSION:JUDGE_VERSION,temperature:null,reasoning_effort:requestedModel.startsWith('gpt-5.4')?'none':null,provider:'OpenAI',response_id:payload.id||null,usage:payload.usage?{input_tokens:payload.usage.input_tokens??null,output_tokens:payload.usage.output_tokens??null}:null,judge_latency_ms:now()-started,created_at:new Date(now()).toISOString()}});
  }catch(error){return json({error:error.name==='AbortError'?'评分请求超时；可手动重试。':'无法连接模型服务；可手动重试。',code:error.name==='AbortError'?'judge_timeout':'connection_error'},502);}finally{clearTimeout(timer);}
 };
}
