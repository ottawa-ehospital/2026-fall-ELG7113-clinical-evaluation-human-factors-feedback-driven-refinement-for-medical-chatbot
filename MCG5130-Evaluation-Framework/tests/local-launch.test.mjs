import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {LOCAL_APP_ID,LOCAL_HEALTH_PATH,localProjectId} from '../scripts/local-service-info.mjs';

const exec=promisify(execFile),root=path.resolve(import.meta.dirname,'..');
async function launch(port,...args){
 const env={...process.env,PORT:String(port)};delete env.OPENAI_API_KEY;
 try{return {code:0,...await exec(process.execPath,[path.join(root,'scripts/launch.mjs'),...args],{cwd:root,env,windowsHide:true,timeout:20000,maxBuffer:64000})};}
 catch(error){return {code:error.code,stdout:error.stdout,stderr:error.stderr};}
}
function listen(server,port=0){return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve(server.address().port));});}
function close(server){return new Promise(resolve=>server.close(resolve));}
async function unusedPort(){const s=http.createServer();const port=await listen(s);await close(s);return port;}
const endpoint=(port,pathname='/')=>'http://127.0.0.1:'+port+pathname;

test('local launcher survives its caller, reuses the same project, and can stop and restart',async t=>{
 const port=await unusedPort();t.after(()=>launch(port,'--stop'));
 const first=await launch(port,'--no-open');assert.equal(first.code,0,first.stderr);
 assert.match(first.stdout,/started in the background/);
 const health=await(await fetch(endpoint(port,LOCAL_HEALTH_PATH))).json();
 assert.equal(health.app,LOCAL_APP_ID);assert.equal(health.project_id,localProjectId(root));assert.equal(health.port,port);
 const index=await fetch(endpoint(port));assert.equal(index.status,200);assert.match(await index.text(),/Eval-Demo/);
 assert.equal((await fetch(endpoint(port,'/app.js'))).status,200);
 const config=await(await fetch(endpoint(port,'/api/judge/config'))).json();assert.equal(config.configured,false);
 const again=await launch(port,'--no-open');assert.equal(again.code,0,again.stderr);assert.match(again.stdout,/already running/);
 assert.equal((await(await fetch(endpoint(port,LOCAL_HEALTH_PATH))).json()).pid,health.pid);
 const stopped=await launch(port,'--stop');assert.equal(stopped.code,0,stopped.stderr);
 await assert.rejects(fetch(endpoint(port),{signal:AbortSignal.timeout(1000)}));
 assert.equal((await launch(port,'--stop')).code,0);
 assert.equal((await launch(port,'--no-open')).code,0);
 assert.equal((await fetch(endpoint(port))).status,200);
});

test('an occupied port from a different project is preserved for both start and stop',async t=>{
 const server=http.createServer((req,res)=>{res.writeHead(200,{'content-type':'application/json'});res.end(JSON.stringify({app:LOCAL_APP_ID,project_id:localProjectId(path.join(root,'different-project')),pid:process.pid}));});
 const port=await listen(server);t.after(()=>close(server));
 for(const flag of ['--no-open','--stop']){
  const result=await launch(port,flag);assert.equal(result.code,1);assert.match(result.stderr,/another service or project/);
  assert.equal((await fetch(endpoint(port))).status,200);
 }
});

test('invalid port configuration fails clearly before starting a server',async()=>{
 const result=await launch('not-a-port','--no-open');assert.equal(result.code,1);assert.match(result.stderr,/PORT must be an integer/);
});
