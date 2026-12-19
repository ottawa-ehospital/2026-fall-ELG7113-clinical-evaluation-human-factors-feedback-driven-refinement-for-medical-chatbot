import {createJudgeApi} from '../server/judge-api.js';
const judgeApi=createJudgeApi();
export default {
 async fetch(request,env,ctx) {
  void ctx;
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/'))return judgeApi(request,env);
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const asset=ASSETS[url.pathname==='/'?'/index.html':url.pathname];
  if(!asset)return new Response('Not found',{status:404});
  return new Response(request.method==='HEAD'?null:asset.body,{headers:{'content-type':asset.type,'cache-control':'no-cache','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin'}});
 }
};
