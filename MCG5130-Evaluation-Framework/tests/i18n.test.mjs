import test from 'node:test';
import assert from 'node:assert/strict';
import {TRANSLATIONS,LANGUAGES,translate as tr,translateHtml as ui,normalizeLocale,setLanguage,getLanguage,message} from '../dist/i18n.js';
import {createJudgeController} from '../dist/judge-view.js';
import {buildJudgeJob,judgeHash} from '../dist/judge.js';

test('all interface entries contain Chinese, English, French and Arabic',()=>{
 assert.equal(LANGUAGES.length,4);for(const row of TRANSLATIONS){assert.equal(row.length,4);assert.equal(row.every(value=>typeof value==='string'&&value.trim().length>0),true);}
 assert.equal(normalizeLocale('fr-CA'),'fr');assert.equal(normalizeLocale('ar-SA'),'ar');assert.equal(normalizeLocale('unsupported'),'zh');
});
test('fixed markup translates labels and accessibility text while keeping identifiers and values stable',()=>{
 const html='<button id="pass" data-action="查看" title="评分标准">查看</button><option value="Student">Student</option>';
 const french=ui(html,'fr');assert.match(french,/title="Critères"/);assert.match(french,/>Afficher</);assert.match(french,/id="pass" data-action="查看"/);assert.match(french,/value="Student">Étudiant/);
 assert.equal(ui('<span>/</span>','en'),'<span>/</span>');assert.equal(ui('<pre>{"verdict":"pass"}</pre>','ar'),'<pre>{"verdict":"pass"}</pre>');
});
test('dynamic sentence templates and status descriptors follow the current language',()=>{
 setLanguage('fr');assert.equal(tr(message('Scoring {current} / {total} · {caseId}',{current:2,total:4,caseId:'K02'})),'Évaluation 2 / 4 · K02');
 setLanguage('ar');assert.match(tr(message('Eligible {eligible} / {total} records',{eligible:3,total:5})),/3/);assert.match(tr('Summary fidelity'),/الملخص/);setLanguage('zh');
});
test('locale updates the document language and direction and remembers the choice',()=>{
 const previousDocument=globalThis.document,previousStorage=globalThis.localStorage,memory=new Map();globalThis.document={documentElement:{},title:''};globalThis.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 try{setLanguage('ar');assert.equal(document.documentElement.dir,'rtl');assert.equal(document.documentElement.lang,'ar');assert.equal(memory.get('mcel.locale'),'ar');assert.equal(document.title,'Eval-Demo');setLanguage('fr');assert.equal(document.documentElement.dir,'ltr');assert.equal(document.documentElement.lang,'fr');assert.equal(getLanguage(),'fr');assert.equal(document.title,'Eval-Demo');}finally{globalThis.document=previousDocument;globalThis.localStorage=previousStorage;setLanguage('zh');}
});
test('all four interface locales preserve source text, answer text, imported verdicts and data fingerprints',async()=>{
 const bundle={schema_version:'0.1.0',dataset:{id:'multilingual-test',title:'中文 Français العربية English',version:'1',provenance:'synthetic',reference_status:'authored'},cases:[{id:'M01',task_type:'summary',input:{text:'原文 النص original source'},reference:{expected_behavior:'保留原文'}}],runs:[{id:'run-01',system:{id:'bot',name:'原始名称 اسم',version:'1',kind:'llm_only'},provenance:'synthetic',records:[{case_id:'M01',status:'success',output:{summary:'查看'}}]}]};
 const initial=JSON.stringify(bundle),hash=await judgeHash(bundle),job=await buildJudgeJob(bundle,'run-01','M01','summary_fidelity',hash),previousStorage=globalThis.localStorage;const memory=new Map();globalThis.localStorage={getItem:k=>memory.get(k)||null,setItem:(k,v)=>memory.set(k,v)};
 try{const controller=createJudgeController({getBundle:()=>bundle,getHash:()=>hash,toast:()=>{},render:()=>{},download:()=>{}});await controller.sync({results:[{job_id:job.id,status:'completed',model:'declared-test-model',decision:{verdict:'pass',reason:'查看',evidence:[]}}]});const before=JSON.stringify(controller.exportState());
 await controller.action('judge-step',{dataset:{step:'results'}});
 for(const locale of ['zh','en','fr','ar']){setLanguage(locale);const html=controller.render();assert.equal(html.includes('原始名称 اسم'),true);assert.equal(html.includes('class="judge-reason">查看</td>'),true);assert.equal(JSON.stringify(controller.exportState()),before);assert.equal(JSON.stringify(bundle),initial);assert.equal(await judgeHash(bundle),hash);assert.equal(html.includes(tr('Chatbot 评估')),true);}
 }finally{globalThis.localStorage=previousStorage;setLanguage('zh');}
});
