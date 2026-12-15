import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {banks,accessed} from '../research/reference-bank-2026-10-30.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const expected=[10,20,20];
const ids=new Set();
const counts=[];
for(let i=0;i<banks.length;i++){
 const bank=banks[i];
 if(bank.items.length!==expected[i])throw new Error('Incorrect item count: '+bank.title);
 const sourceWords={};
 for(const item of bank.items){
  if(ids.has(item.id))throw new Error('Duplicate ID: '+item.id);
  ids.add(item.id);
  if(!item.question||!item.answer||item.key_points.length<3||!item.sources.length)throw new Error('Incomplete item: '+item.id);
  if(/[\u3400-\u9fff]/u.test(JSON.stringify(item)))throw new Error('Non-English item: '+item.id);
  for(const code of item.sources){
   const source=bank.sources[code];
   if(!source||!source.section||new URL(source.url).protocol!=='https:')throw new Error('Invalid reference: '+item.id);
  }
  const wordCount=[item.topic,item.question,...item.key_points,item.answer].join(' ').split(/\s+/u).length;
  // Conservative upper bound for primary-source paraphrase, excluding bibliographic fields.
  const primary=item.sources[0];
  sourceWords[primary]=(sourceWords[primary]||0)+wordCount;
  if(wordCount>200)throw new Error('Source-summary budget exceeded: '+item.id+' ('+wordCount+')');
 }
 counts.push({title:bank.title,items:bank.items.length,sources:Object.keys(bank.sources).length,primary_source_words:sourceWords});
}
const data={accessed,version:'1.0',method:'Purposefully selected, source-adapted educational scenarios; no original patient records; reference answers independently paraphrased from the cited public health resources; not independently clinician-validated.',banks};
const dataPath=path.join(root,'research','reference-bank-2026-10-30.json');
writeFileSync(dataPath,JSON.stringify(data,null,2)+'\n','utf8');
const python=process.env.EXAM_DOCUMENT_PYTHON||(process.platform==='win32'?'python':'python3');
const result=spawnSync(python,[path.join(root,'scripts','render-reference-documents.py'),dataPath,root],{encoding:'utf8'});
process.stdout.write(result.stdout||'');
process.stderr.write(result.stderr||'');
if(result.status!==0)process.exit(result.status??1);
writeFileSync(path.join(root,'research','reference-bank-validation.json'),JSON.stringify({checked_at:accessed,total:ids.size,checks:['Exact topic counts','Unique IDs','English question content','Required fields','Valid source mapping and HTTPS links','Source sections recorded','Per-item paraphrase budget','DOCX package, labels and hyperlinks re-read'],banks:counts},null,2)+'\n');
console.log('Validated '+ids.size+' items; three documents saved in '+root);
