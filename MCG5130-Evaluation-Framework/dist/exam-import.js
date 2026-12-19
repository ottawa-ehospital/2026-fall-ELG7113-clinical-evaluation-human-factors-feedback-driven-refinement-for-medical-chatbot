import {validateBankItems} from './exam-engine.js';
// Read only the two XML parts we need; never extract files or execute Office content.
export async function readDocxParts(buffer){
 const b=new Uint8Array(buffer),v=new DataView(b.buffer,b.byteOffset,b.byteLength);if(b.length>25*1024*1024)throw new Error('Word file must be under 25 MB.');
 let end=-1;for(let p=b.length-22;p>=Math.max(0,b.length-65557);p--)if(v.getUint32(p,true)===0x06054b50){end=p;break;}if(end<0)throw new Error('Not a valid DOCX ZIP file.');
 const count=v.getUint16(end+10,true);let p=v.getUint32(end+16,true);if(count>1000)throw new Error('DOCX archive has too many entries.');const parts={};
 for(let i=0;i<count;i++){
  if(p+46>b.length||v.getUint32(p,true)!==0x02014b50)throw new Error('Invalid DOCX directory.');
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),n=v.getUint16(p+28,true),x=v.getUint16(p+30,true),c=v.getUint16(p+32,true),offset=v.getUint32(p+42,true);
  const name=new TextDecoder().decode(b.slice(p+46,p+46+n));p+=46+n+x+c;
  if(!['word/document.xml','word/_rels/document.xml.rels'].includes(name))continue;
  if(parts[name]||flags&1||size>3*1024*1024||offset+30>b.length||v.getUint32(offset,true)!==0x04034b50)throw new Error('Unsupported or oversized DOCX XML part.');
  const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);if(start+compressed>b.length)throw new Error('Truncated DOCX part.');let raw=b.slice(start,start+compressed);
  if(method===8){let stream;try{stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));}catch{throw new Error('This browser cannot read DOCX compression. Use the JSON template or a current browser.');}const reader=stream.getReader(),chunks=[];let total=0;while(true){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>3*1024*1024){await reader.cancel();throw new Error('Expanded DOCX XML is too large.');}chunks.push(r.value);}raw=new Uint8Array(total);let pos=0;for(const chunk of chunks){raw.set(chunk,pos);pos+=chunk.length;}}
  else if(method!==0)throw new Error('Unsupported DOCX compression.');
  if(raw.length!==size)throw new Error('DOCX size mismatch.');parts[name]=new TextDecoder().decode(raw);
 }
 if(!parts['word/document.xml'])throw new Error('DOCX document.xml missing.');return parts;
}
export function parseBankParagraphs(paragraphs,{domain='Imported',kind='basic'}={}){
 const rows=[];let current=null,field='';
 const labels={'question':'question','patient question':'question','key points':'key_points','answer':'answer','expected answer':'answer','case description':'case_description','analysis':'analysis','keywords':'keywords','sources':'sources','sources and evidence location':'sources','domain':'domain','kind':'kind','provenance':'provenance'};
 const finish=()=>{if(!current)return;const r={...current};for(const f of ['question','answer','case_description','analysis'])r[f]=(r[f]||[]).join('\n').trim();r.domain=r.domain?.join(' ')||domain;r.kind=r.kind?.join(' ')||kind;r.provenance=r.provenance?.join(' ')||'User-uploaded source-adapted draft';r.keywords=(r.keywords||[]).flatMap(x=>x.split(';')).map(x=>x.trim()).filter(Boolean);r.sources=r.sources||[];delete r._urls;rows.push(r);};
 for(const para of paragraphs){const text=para.text.trim();if(!text)continue;const header=text.match(/^(?=[A-Z0-9._-]*\d)([A-Z][A-Z0-9]*(?:[-_.][A-Z0-9]+)+)\s+(.+)$/i);
  if(header){finish();current={id:header[1],topic:header[2],key_points:[],sources:[]};field='';continue;}if(!current)continue;
  const normalized=text.replace(/^[【\[]|[】\]:：]$/g,'').trim().toLowerCase();if(labels[normalized]){field=labels[normalized];continue;}
  if(field==='sources'){const urls=[...(para.links||[]),...(text.match(/https?:\/\/[^\s<>]+/g)||[])].map(u=>u.replace(/[.,;)]$/,''));for(const url of new Set(urls))current.sources.push({title:text.replace(/https?:\/\/\S+/g,'').trim()||url,url,section:'See the cited page; uploaded reference',accessed:new Date().toISOString().slice(0,10)});}
  else if(field){(current[field]??=[]).push(text.replace(/^[•\u2022]\s*/,''));}
 }
 finish();return validateBankItems(rows);
}
export function parseDocxXml(parts,options={}){
 const parse=xml=>{if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw new Error('Unsupported XML declarations.');const doc=new DOMParser().parseFromString(xml,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw new Error('Invalid Word XML.');return doc;};
 const rels={};if(parts['word/_rels/document.xml.rels'])for(const r of parse(parts['word/_rels/document.xml.rels']).getElementsByTagName('Relationship'))if(r.getAttribute('TargetMode')==='External')rels[r.getAttribute('Id')]=r.getAttribute('Target');
 const doc=parse(parts['word/document.xml']),w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',r='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const paragraphs=[...doc.getElementsByTagNameNS(w,'p')].map(p=>({text:[...p.getElementsByTagNameNS(w,'t')].map(t=>t.textContent).join(''),links:[...p.getElementsByTagNameNS(w,'hyperlink')].map(h=>rels[h.getAttributeNS(r,'id')]).filter(Boolean)}));
 return parseBankParagraphs(paragraphs,options);
}
export function mergeBank(existing,imported){
 const checked=validateBankItems(imported),byId=new Map(existing.map(x=>[x.id,x]));let duplicates=0;
 for(const q of checked){const old=byId.get(q.id);if(old){const same=['kind','question','case_description','analysis','answer','key_points'].every(k=>JSON.stringify(old[k])===JSON.stringify(q[k]));if(!same)throw new Error('Conflicting ID '+q.id+'. Give a revised question a new ID; existing bank kept.');duplicates++;}else byId.set(q.id,q);}
 if(byId.size>1000)throw new Error('Bank limit: 1000 questions.');return {items:[...byId.values()],added:checked.length-duplicates,duplicates};
}
