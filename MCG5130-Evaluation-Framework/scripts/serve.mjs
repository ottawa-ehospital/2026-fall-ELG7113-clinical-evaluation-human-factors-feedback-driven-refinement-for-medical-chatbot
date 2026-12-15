import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {createJudgeApi} from '../server/judge-api.js';
import {LOCAL_APP_ID,LOCAL_HEALTH_PATH,localProjectId,localPort} from './local-service-info.mjs';
const project=path.resolve(import.meta.dirname,'..'),root=path.join(project,'dist'),port=localPort(),api=createJudgeApi();
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try {
  const url=new URL(req.url,'http://127.0.0.1:'+port);
  if(url.pathname===LOCAL_HEALTH_PATH&&req.method==='GET'){
   res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
   res.end(JSON.stringify({app:LOCAL_APP_ID,project_id:localProjectId(project),pid:process.pid,port}));return;
  }
  if(url.pathname.startsWith('/api/')) {
   const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>100000){res.writeHead(413);res.end('Too large');return;}chunks.push(chunk);}
   const headers=new Headers(req.headers);headers.set('oai-authenticated-user-id','local-development-only');
   const request=new Request(url,{method:req.method,headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});
   const response=await api(request,{OPENAI_API_KEY:process.env.OPENAI_API_KEY,JUDGE_MODEL:process.env.JUDGE_MODEL});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
  }
  const pathname=decodeURIComponent(url.pathname),file=path.resolve(root,'.'+(pathname==='/'?'/index.html':pathname));
  if(!file.startsWith(root+path.sep)||pathname.startsWith('/server/')||pathname.startsWith('/.openai/')){res.writeHead(403);res.end();return;}
  const info=await stat(file);if(!info.isFile())throw new Error();res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));
 }catch{res.writeHead(404);res.end('Not found');}
});
server.on('error',error=>{
 const launcher=process.platform==='darwin'?'Start-Eval-Demo.command':'Start-Eval-Lab.cmd';
 console.error(error.code==='EADDRINUSE'?'Port '+port+' is already in use. Use '+launcher+' to check the existing service.':'Local server could not start: '+error.message);
 process.exitCode=1;
});
server.listen(port,'127.0.0.1',()=>{console.log('Project: '+project);console.log('Local: http://127.0.0.1:'+port);});
process.on('SIGINT',()=>server.close(()=>process.exit(0)));
