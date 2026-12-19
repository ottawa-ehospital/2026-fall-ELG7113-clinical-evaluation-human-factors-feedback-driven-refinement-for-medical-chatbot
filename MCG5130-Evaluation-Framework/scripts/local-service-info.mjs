import {createHash} from 'node:crypto';
import path from 'node:path';

export const LOCAL_APP_ID='eval-demo';
export const LOCAL_HEALTH_PATH='/api/local/health';
export function localProjectId(root){
 const resolved=path.resolve(root);
 return createHash('sha256').update(process.platform==='win32'?resolved.toLowerCase():resolved).digest('hex');
}
export function localPort(value=process.env.PORT){
 const port=Number(value||4173);
 if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be an integer between 1 and 65535.');
 return port;
}
