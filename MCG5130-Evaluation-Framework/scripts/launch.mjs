import http from 'node:http';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {mkdirSync,openSync,closeSync} from 'node:fs';
import {LOCAL_APP_ID,LOCAL_HEALTH_PATH,localProjectId,localPort} from './local-service-info.mjs';

const root=path.resolve(import.meta.dirname,'..');
const log=path.join(root,'reports','local-server.log');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function inspect(port){
 return new Promise(resolve=>{
  const request=http.get({hostname:'127.0.0.1',port,path:LOCAL_HEALTH_PATH,timeout:1000},response=>{
   let raw='';response.setEncoding('utf8');
   response.on('data',chunk=>{raw+=chunk;if(raw.length>16000)request.destroy(new Error('Unexpected response.'));});
   response.on('error',()=>resolve({state:'occupied'}));
   response.on('end',()=>{
    try{
     const info=JSON.parse(raw);
     resolve(response.statusCode===200&&info.app===LOCAL_APP_ID&&info.project_id===localProjectId(root)&&Number.isInteger(info.pid)&&info.pid>0?{state:'ready',info}:{state:'occupied'});
    }catch{resolve({state:'occupied'});}
   });
  });
  request.on('timeout',()=>request.destroy(new Error('Connection timed out.')));
  request.on('error',error=>resolve({state:error.code==='ECONNREFUSED'?'stopped':'occupied'}));
 });
}
async function waitFor(port,target){
 const until=Date.now()+12000;
 do{const status=await inspect(port);if(status.state===target)return status;await pause(150);}while(Date.now()<until);
 throw new Error(target==='ready'?'The server did not become ready. See '+log:'The server did not stop. See '+log);
}
async function start(port){
 mkdirSync(path.dirname(log),{recursive:true});const output=openSync(log,'a');
 try{
  await new Promise((resolve,reject)=>{
   const child=spawn(process.execPath,[path.join(root,'scripts','serve.mjs')],{cwd:root,env:{...process.env,PORT:String(port)},detached:true,windowsHide:true,stdio:['ignore',output,output]});
   child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
  });
 }finally{closeSync(output);}
 return waitFor(port,'ready');
}
async function openBrowser(url){
 const command=process.platform==='win32'?'rundll32.exe':process.platform==='darwin'?'open':'xdg-open';
 const args=process.platform==='win32'?['url.dll,FileProtocolHandler',url]:[url];
 await new Promise((resolve,reject)=>{
  const child=spawn(command,args,{detached:true,windowsHide:true,stdio:'ignore'});
  child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});
 });
}
try{
 const args=process.argv.slice(2);
 if(args.some(arg=>!['--no-open','--stop'].includes(arg)))throw new Error('Supported options: --no-open, --stop.');
 const port=localPort(),url='http://127.0.0.1:'+port+'/';let status=await inspect(port);
 if(status.state==='occupied')throw new Error('Port '+port+' belongs to another service or project. No process was stopped and the port was not changed.');
 if(args.includes('--stop')){
  if(status.state==='ready'){process.kill(status.info.pid);await waitFor(port,'stopped');}
  console.log('Eval-Demo is stopped.');
 }else{
  const reused=status.state==='ready';if(!reused)status=await start(port);
  console.log(reused?'Eval-Demo is already running.':'Eval-Demo started in the background.');
  console.log('Project: '+root);console.log('Open: '+url);console.log('Closing this window will not stop the server.');console.log('Log: '+log);
  if(!args.includes('--no-open')){
   try{await openBrowser(url);}catch{console.log('The server is ready. Open the URL above in your browser.');}
  }
 }
}catch(error){console.error('Eval-Demo: '+error.message);process.exitCode=1;}
