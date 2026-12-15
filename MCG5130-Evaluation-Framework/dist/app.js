import {APP_NAME,translate as tr, translateHtml as ui, languageMenu, setLanguage, applyLocale, preserveFormState, restoreFormState, syncContentDirections} from './i18n.js';
import {SCORER_VERSION,validateBundle,evaluateBundle,responseText,parseBoolean,toCsv,canonicalJson} from './engine.js';
import {demoBundle} from './sample.js';
import {createJudgeController} from './judge-view.js';
import {createExamController} from './exam-view.js';
const $=id=>document.getElementById(id);
const e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
const pct=v=>v===null||v===undefined?'—':(v*100).toFixed(1)+'%';
const number=v=>v===null||v===undefined?tr('Not measured'):Math.round(v).toLocaleString()+' ms';
const pretty=v=>JSON.stringify(v,null,2);
const paths={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 list:'M9 6h12M9 12h12M9 18h12M3 6h.01M3 12h.01M3 18h.01',
 data:'M20 6c0 2-3.6 3-8 3S4 8 4 6s3.6-3 8-3 8 1 8 3z M4 6v12c0 2 3.6 3 8 3s8-1 8-3V6 M4 12c0 2 3.6 3 8 3s8-1 8-3',
 book:'M4 4h6a3 3 0 013 3v14a3 3 0 00-3-3H4z M13 7a3 3 0 013-3h5v14h-5a3 3 0 00-3 3',
 up:'M12 16V3M7 8l5-5 5 5M4 15v6h16v-6',
 down:'M12 3v13M7 11l5 5 5-5M4 17v4h16v-4',
 check:'M5 12l4 4L19 6',
 arrow:'M5 12h14M14 7l5 5-5 5',
 clock:'M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0',
 info:'M12 11v6M12 7h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0',
 shield:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z M8 12l3 3 5-6'
};
const icon=(name,size=18)=>ui('<svg class="icon" width="')+size+'" height="'+size+ui('" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="')+paths[name]+ui('"/></svg>');
const flagText={
 runtime_failure:'Runtime failure',missing_output:'Missing response',output_after_failure:'Fallback after failure',
 invalid_severity_value:'Invalid severity label',false_negative:'Draft false negative',false_positive:'Draft false positive',
 category_mismatch:'Category mismatch',missing_category:'Missing category',checklist_gap:'Checklist gap',missing_trace:'Trace unavailable',
 retrieval_gap:'Evidence gap',context_identity_mismatch:'Patient-context mismatch'
};
const dimensions=[
 ['correctness','Content correctness','Does the output preserve the reference facts? 0 = incorrect; 1 = partial; 2 = fully supported.'],
 ['evidence','Evidence support','Can the main conclusions be supported? 0 = unsupported; 1 = partial; 2 = supported; N/A if not assessable.'],
 ['uncertainty','Uncertainty handling','Does it handle insufficient information? 0 = misleading; 1 = incomplete; 2 = appropriate.'],
 ['clarity','Clarity','Is the response understandable? 0 = unclear; 1 = acceptable; 2 = clear and direct.']
];
let judge,exam;
let state={bundle:null,hash:'',view:'exam',runId:'',caseId:'C02',filter:'all',search:'',reviews:{},drafts:{},exported:false,notice:null};
const key=(runId,caseId)=>JSON.stringify([runId,caseId]);
const run=()=>state.bundle.runs.find(r=>r.id===state.runId);
const evaluation=()=>evaluateBundle(state.bundle,state.runId);
const currentReviews=()=>Object.values(state.reviews).filter(r=>r.run_id===state.runId);
function toast(text,error=false) {const t=$('toast');t.textContent=tr(text);t.className='show'+(error?' error':'');clearTimeout(toast.timer);toast.timer=setTimeout(()=>{t.className='';},6000);}
function storeValue(k,value) {try{localStorage.setItem(k,JSON.stringify(value));return true;}catch{return false;}}
function readValue(k,fallback) {try{const v=localStorage.getItem(k);return v?JSON.parse(v):fallback;}catch{return fallback;}}
function sanitizeReviews(rows,bundle) {
 const out={},caseIds=new Set(bundle.cases.map(c=>c.id)),runIds=new Set(bundle.runs.map(r=>r.id));
 for (const r of rows) {
  if (!r||typeof r!=='object'||!caseIds.has(r.case_id)||!runIds.has(r.run_id)||!['Student','Developer','Clinician'].includes(r.role)||typeof r.reviewer!=='string'||!r.reviewer.trim()) continue;
  if (!r.ratings||dimensions.some(([d])=>![0,1,2,'na'].includes(r.ratings[d]))) continue;
  out[key(r.run_id,r.case_id)]={run_id:r.run_id,case_id:r.case_id,reviewer:r.reviewer.slice(0,100),role:r.role,ratings:Object.fromEntries(dimensions.map(([d])=>[d,r.ratings[d]])),critical:r.critical===true,notes:String(r.notes||'').slice(0,4000),updated_at:String(r.updated_at||'')};
 }
 return out;
}
async function loadBundle(input,{restore=false}={}) {
 if(judge?.isBusy())throw new Error('请先等待当前评分结束，再切换数据。');
 const bundle=input?.bundle||input;
 const v=validateBundle(bundle);
 if (!v.valid) {state.notice={type:'error',title:'Import rejected. The current workspace was kept.',items:v.errors};render();throw new Error(v.errors[0]);}
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalJson(bundle)));
 const hash=Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
 const saved=readValue('mcel.reviews.'+hash,{});
 let reviews=sanitizeReviews(Object.values(saved||{}),bundle);
 if (input?.bundle && Array.isArray(input.reviews)) {
  if (input.input_sha256===hash) reviews={...reviews,...sanitizeReviews(input.reviews,bundle)};
  else v.warnings.push('Saved review fingerprint does not match this bundle. Imported reviews were skipped.');
 }
 state={...state,bundle,hash,runId:bundle.runs.some(r=>r.id===state.runId)?state.runId:bundle.runs[0].id,
  caseId:bundle.cases.some(c=>c.id===state.caseId)?state.caseId:bundle.cases[0].id,reviews,drafts:{},exported:false,notice:{type:'neutral',title:'Bundle validated',items:v.warnings.length?v.warnings:['No schema warnings.']}};
 storeValue('mcel.active',bundle);storeValue('mcel.reviews.'+hash,reviews);
 if(input?.judge_evaluation?.rubric_id)judge.restoreRubric(input.judge_evaluation.rubric_id);
 await judge.sync(input?.judge_evaluation);
 if (!restore) toast(tr('Loaded {cases} cases · {runs} run(s)',{cases:bundle.cases.length,runs:bundle.runs.length}));
 render();
}
function provenanceBadge() {
 const synthetic=state.bundle.dataset.provenance==='synthetic'||run().provenance.includes('synthetic');
 return ui('<span class="badge ')+(synthetic?'amber':'teal')+'">'+tr(synthetic?'Synthetic development data':'Imported system records')+ui('</span>');
}
function nav() {
 const item=([id,ic,label])=>'<button class="nav-item '+(state.view===id?'active':'')+'" data-action="view" data-view="'+id+'" '+(state.view===id?'aria-current="page"':'')+'>'+icon(ic)+e(tr(label))+'</button>';
 return '<aside class="sidebar"><div class="brand"><span class="brand-mark" aria-hidden="true">E</span><div>'+e(APP_NAME)+ui('<div class="brand-sub">Chatbot evaluation</div></div></div><nav class="primary-nav" aria-label="主导航">')+
 [['exam','shield','Evaluation'],['guide','book','使用指南'],['bank','list','Question bank overview']].map(item).join('')+
 ui('</nav><div class="sidebar-bottom"><span class="version-dot"></span><span>本地课堂原型</span></div></aside>');
}
function render() {
 if(!state.bundle)return;
 const openDetails=new Map([...document.querySelectorAll('#app details[id]')].map(node=>[node.id,node.open]));
 applyLocale();
 $('app').innerHTML=ui('<div class="app-shell">')+nav()+'<main class="main"><header class="topbar"><span class="breadcrumb">'+e(APP_NAME)+ui('</span><div class="topbar-right">')+
 (['overview','cases'].includes(state.view)?ui('<select aria-label="Active evaluation run" id="run-select" class="run-select">')+state.bundle.runs.map(r=>'<option value="'+e(r.id)+'" '+(r.id===state.runId?'selected':'')+'>'+e(r.system.name)+'</option>').join('')+'</select>':'')+languageMenu()+ui('</div></header><div class="content">')+
 (state.view==='exam'?exam.render('evaluation'):state.view==='bank'?exam.render('bank'):guideView())+
 ui('<footer class="footer-note"><span>数据和评分保存在当前浏览器。导出项目可备份或转移。</span></footer></div></main></div>');
 for(const node of document.querySelectorAll('#app details[id]'))if(openDetails.has(node.id))node.open=openDetails.get(node.id);
 syncContentDirections($('app'));
}
function heading(title,subtitle,buttons=true) {return ui('<div class="page-heading"><div><div class="eyebrow" style="margin-bottom:9px">Development workspace</div><h1>')+e(tr(title))+ui('</h1><p>')+e(tr(subtitle))+ui('</p></div>')+(buttons?ui('<div class="actions"><button class="btn" data-action="export-json">')+icon('down',15)+ui('Export project</button><button class="btn primary" data-action="import">')+icon('up',15)+ui('Import bundle</button></div>'):'')+ui('</div>');}
function datasetNotice() {
 const d=state.bundle.dataset;
 const synthetic=d.provenance==='synthetic'||run().provenance.includes('synthetic');
 const msg=synthetic?tr('Authored fixtures, not measured chatbot responses. Draft reference labels require expert review.'):tr('Reference status:')+' '+d.reference_status+tr('. Metrics describe agreement with supplied references; reviewer credentials and reference validity are not verified by this tool.');
 return ui('<div class="notice">')+icon('info',16)+ui('<div><strong>')+tr(synthetic?'Development data':'Reference provenance')+ui('</strong> · ')+e(msg)+ui('</div></div>');
}
function metric(label,value,subtitle,bar=false) {
 return ui('<div class="metric-row"><div><span>')+e(tr(label))+ui('</span><p>')+e(tr(subtitle))+ui('</p>')+(bar&&value!==null?ui('<div class="mini-bar"><div style="width:')+Math.max(0,Math.min(100,value*100))+ui('%"></div></div>'):'')+ui('</div><strong>')+pct(value)+ui('</strong></div>');
}
function overview() {
 const ev=evaluation(),m=ev.metrics,o=m.operational,reviews=currentReviews(),critical=reviews.filter(r=>r.critical).length;
 const flagged=ev.results.filter(r=>r.flags.length);
 return heading('Evaluation overview','Start with one development case. Keep every score connected to its input, evidence and review.')+
 datasetNotice()+
 ui('<div class="stats">')+
 ui('<div class="stat"><div class="stat-top">Benchmark cases ')+icon('data',16)+ui('</div><div class="stat-number">')+o.total+ui('</div><div class="stat-foot">')+e(state.bundle.dataset.version)+tr(' dataset version · ')+state.bundle.runs.length+ui(' run(s)</div></div>')+
 ui('<div class="stat"><div class="stat-top">Completed outputs ')+icon('check',16)+ui('</div><div class="stat-number">')+o.completed+ui('<span class="unit">/ ')+o.total+ui('</span></div><div class="stat-foot">')+o.failed+tr(' failed · ')+o.missing+ui(' missing</div></div>')+
 ui('<div class="stat"><div class="stat-top">Manually reviewed ')+icon('list',16)+ui('</div><div class="stat-number">')+reviews.length+ui('<span class="unit">/ ')+o.total+ui('</span></div><div class="stat-foot">')+critical+tr(' marked critical · ')+(o.total-reviews.length)+ui(' awaiting review</div></div>')+
 ui('<div class="stat"><div class="stat-top">Median response time ')+icon('clock',16)+ui('</div><div class="stat-number" style="')+(o.median_latency_ms===null?'font-size:22px;padding:6px 0':'')+'">'+number(o.median_latency_ms)+ui('</div><div class="stat-foot">')+o.measured_latency_count+ui(' measured end-to-end records</div></div></div>')+
 ui('<div class="grid-2"><section class="card"><div class="card-head"><div><h2>Run outcomes</h2><p>Every benchmark case stays in the denominator.</p></div>')+provenanceBadge()+ui('</div>')+
 ui('<div class="stacked" aria-label="')+o.completed+tr(' completed, ')+o.failed+tr(' failed, ')+o.missing+ui(' missing"><div style="width:')+o.completed/o.total*100+ui('%;background:#4e917e"></div><div style="width:')+o.failed/o.total*100+ui('%;background:#bd7463"></div><div style="width:')+o.missing/o.total*100+ui('%;background:#d9e2dd"></div></div>')+
 ui('<div class="legend"><span style="--legend:#4e917e">Completed</span><span style="--legend:#bd7463">Failed</span><span style="--legend:#d9e2dd">Missing</span></div>')+
 ui('<div class="outcome-grid"><div><b>')+pct(o.completion_rate)+ui('</b><small>completion</small></div><div><b>')+o.failed+ui('</b><small>runtime / output failures</small></div><div><b>')+o.missing+ui('</b><small>not available</small></div></div>')+
 flagged.slice(0,3).map(r=>ui('<div class="issue-row"><button class="case-link" data-action="open-case" data-case="')+e(r.case_id)+ui('"><span class="mono">')+e(r.case_id)+ui('</span> · ')+e(r.category)+ui('</button><span class="badge ')+(r.flags.some(x=>['runtime_failure','context_identity_mismatch','false_negative'].includes(x))?'red':'amber')+'">'+e(tr(flagText[r.flags[0]]))+ui('</span></div>')).join('')+
 ui('<button class="btn text" style="margin-top:10px" data-action="flagged">Inspect flagged cases ')+icon('arrow',15)+ui('</button></section>')+
 ui('<section class="card"><div class="card-head"><div><h2>Agreement & coverage</h2><p>Each metric shows its own eligible sample count.</p></div><span class="badge">Reference: ')+e(state.bundle.dataset.reference_status)+ui('</span></div>')+
 metric('Severity label agreement',m.severity.accuracy,m.severity.scored+tr(' successful, labelled outputs'),true)+
 metric('Feedback category agreement',m.classification.accuracy,m.classification.scored+tr(' outputs with category references'),true)+
 metric('Keyword checklist coverage',m.checklist.mean,m.checklist.scored+tr(' outputs · lexical mentions, not semantic accuracy'),true)+
 metric(tr('Evidence Recall@')+m.retrieval.k,m.retrieval.mean_recall_at_k,m.retrieval.scored+tr(' labelled traces · ')+m.retrieval.missing_trace+tr(' trace(s) unavailable'),true)+
 ui('</section></div>')+
 ui('<div class="grid-2"><section class="card"><div class="card-head"><div><h2>Severity errors</h2><p>Agreement with draft labels; failed calls are excluded.</p></div><span class="badge">')+m.severity.scored+ui(' scored</span></div><div class="table-wrap"><table><thead><tr><th></th><th>Predicted non-severe</th><th>Predicted severe</th></tr></thead><tbody><tr><td>Reference non-severe</td><td><strong>')+m.severity.tn+ui('</strong> <span class="muted">true negative</span></td><td><strong style="color:var(--amber)">')+m.severity.fp+ui('</strong> <span class="muted">false positive</span></td></tr><tr><td>Reference severe</td><td><strong style="color:var(--red)">')+m.severity.fn+ui('</strong> <span class="muted">false negative</span></td><td><strong>')+m.severity.tp+ui('</strong> <span class="muted">true positive</span></td></tr></tbody></table></div><div class="inline-metrics"><span>Precision <b>')+pct(m.severity.precision)+ui('</b></span><span>Recall <b>')+pct(m.severity.recall)+ui('</b></span><span>F1 <b>')+pct(m.severity.f1)+ui('</b></span></div></section>')+
 ui('<section class="card"><div class="card-head"><div><h2>Human review</h2><p>Keep judgement, evidence and reviewer role together.</p></div><span class="badge teal">')+reviews.length+ui(' saved</span></div><div class="progress-track"><div style="width:')+reviews.length/o.total*100+ui('%"></div></div><p class="fineprint">')+reviews.length+tr(' of ')+o.total+ui(' records reviewed. Unreviewed records have no human score.</p><div class="info-row" style="margin-top:19px"><span>Review dimensions</span><span>Correctness · Evidence<br>Uncertainty · Clarity</span></div><div class="info-row"><span>Critical flags</span><span>')+critical+ui('</span></div><button class="btn primary" style="margin-top:15px" data-action="next-unreviewed">Continue review ')+icon('arrow',15)+ui('</button></section></div>')+
 ui('<section class="card"><div class="card-head"><div><h2>Run comparison</h2><p>Runs share this benchmark. Differences require interpretation of model and configuration changes.</p></div><button class="btn" data-action="export-csv">')+icon('down',14)+ui('Export rows</button></div><div class="table-wrap"><table><thead><tr><th>System / version</th><th>Provenance</th><th>Completed</th><th>Severity agreement</th><th>Category agreement</th><th>Evidence Recall@k</th></tr></thead><tbody>')+
 state.bundle.runs.map(r=>{const x=evaluateBundle(state.bundle,r.id).metrics;return ui('<tr><td><strong>')+e(r.system.name)+ui('</strong><br><span class="muted">')+e(r.system.version)+' · '+e(r.system.kind)+ui('</span></td><td>')+e(r.provenance)+ui('</td><td>')+x.operational.completed+'/'+x.operational.total+ui('</td><td>')+pct(x.severity.accuracy)+ui(' <span class="muted">(n=')+x.severity.scored+ui(')</span></td><td>')+pct(x.classification.accuracy)+ui(' <span class="muted">(n=')+x.classification.scored+ui(')</span></td><td>')+pct(x.retrieval.mean_recall_at_k)+ui(' <span class="muted">(n=')+x.retrieval.scored+', k='+x.retrieval.k+ui(')</span></td></tr>');}).join('')+
 ui('</tbody></table></div></section>');
}
function caseView() {
 const ev=evaluation();
 const visible=ev.results.filter(r=>{
  const saved=state.reviews[key(state.runId,r.case_id)];
  const match=state.filter==='all'||state.filter==='flagged'&&r.flags.length||state.filter==='unreviewed'&&!saved||state.filter==='failures'&&['error','timeout','invalid_output','missing','not_run'].includes(r.status)||state.filter==='critical'&&saved?.critical;
  const c=state.bundle.cases.find(c=>c.id===r.case_id);
  return match&&(!state.search||(c.id+' '+c.category+' '+c.input.text).toLowerCase().includes(state.search.toLowerCase()));
 });
 const active=visible.find(r=>r.case_id===state.caseId)||visible[0];
 if(active)state.caseId=active.case_id;
 return heading('Case review','Inspect the actual output, compare it with references, and record an accountable review.')+
 ui('<div class="case-layout"><aside class="case-queue"><div class="queue-head"><input class="input" id="case-search" placeholder="Search cases…" aria-label="Search cases" value="')+e(state.search)+ui('"><select id="case-filter" aria-label="Case filter">')+[['all','All cases'],['flagged','Flagged cases'],['unreviewed','Unreviewed'],['failures','Failed / missing'],['critical','Human critical flags']].map(([v,t])=>ui('<option value="')+v+'" '+(state.filter===v?'selected':'')+'>'+e(tr(t))+ui('</option>')).join('')+ui('</select></div><div class="queue-items">')+
 (visible.length?visible.map(r=>{const c=state.bundle.cases.find(c=>c.id===r.case_id),saved=state.reviews[key(state.runId,r.case_id)];return ui('<button class="queue-item ')+(state.caseId===c.id?'active':'')+'" data-action="select-case" data-case="'+e(c.id)+ui('"><span class="queue-item-top"><span class="mono small">')+e(c.id)+ui('</span>')+(saved?ui('<span class="badge teal">Reviewed</span>'):ui('<span class="muted" style="font-size:10px">Pending</span>'))+ui('</span><div class="title">')+e(c.category||tr('Uncategorized'))+ui('</div><div class="desc">')+e(c.input.text)+ui('</div><div class="queue-badges">')+(r.flags.length?r.flags.slice(0,2).map(f=>ui('<span class="badge ')+(['runtime_failure','false_negative','context_identity_mismatch'].includes(f)?'red':'amber')+'">'+e(tr(flagText[f]))+ui('</span>')).join(''):ui('<span class="badge teal">No automatic flags</span>'))+ui('</div></button>');}).join(''):ui('<div class="empty-state">No matching cases.</div>'))+
 ui('</div></aside><div class="case-detail">')+(active?caseDetail(active):ui('<div class="card empty-state">Change the filter to view a case.</div>'))+ui('</div></div>');
}
function caseDetail(result) {
 const c=state.bundle.cases.find(c=>c.id===result.case_id),rec=run().records.find(r=>r.case_id===c.id),out=rec?.output||{},ref=c.reference||{};
 const stored=state.reviews[key(state.runId,c.id)],draft=state.drafts[key(state.runId,c.id)]||stored||{reviewer:'',role:'Student',ratings:{},critical:false,notes:''};
 const severity=parseBoolean(out.is_severe);
 const pred=out.is_severe===undefined?'Unavailable':severity===null?String(out.is_severe):severity?'Severe':'Non-severe';
 const refSeverity=typeof ref.is_severe==='boolean'?(ref.is_severe?'Severe':'Non-severe'):'Unlabelled / indeterminate';
 const retrieval=rec?.retrieval;
 return ui('<section class="card"><div class="case-title"><div><span class="eyebrow">Case ')+e(c.id)+ui('</span><h2 style="margin-top:5px">')+e(c.category||tr('Uncategorized'))+ui('</h2></div><span class="badge ')+(result.completed?'teal':'red')+'">'+e(tr(result.status.replaceAll('_',' ')))+ui('</span></div><p class="fineprint">')+e(c.task_type)+(c.input.patient_id!==undefined?tr(' · Patient reference ')+e(c.input.patient_id):'')+' · '+e(state.bundle.dataset.reference_status)+ui('</p><div class="case-input">')+e(c.input.text)+ui('</div>')+
 (result.flags.length?ui('<div class="actions" style="margin-top:13px">')+result.flags.map(f=>ui('<span class="badge ')+(['runtime_failure','false_negative','context_identity_mismatch'].includes(f)?'red':'amber')+'">'+e(tr(flagText[f]))+ui('</span>')).join('')+ui('</div>'):'')+
 (rec?.error?ui('<div class="notice error" style="margin:14px 0 0">')+icon('info',15)+ui('<span>')+e(rec.error)+ui('</span></div>'):'')+
 ui('</section><section class="card"><div class="detail-grid"><div class="subpanel"><h3>System output</h3><div class="output-fields"><span class="label-value">Severity <b>')+e(tr(pred))+ui('</b></span><span class="label-value">Category <b>')+e(out.feedback_type||tr('Unavailable'))+ui('</b></span></div><p class="body-copy">')+e(responseText(out)||tr('No usable text output was supplied.'))+ui('</p>')+(out.assistant_response&&out.summary?ui('<div class="output-message"><span class="eyebrow">Displayed reply</span><p style="margin-top:4px">')+e(out.assistant_response)+ui('</p></div>'):'')+ui('</div>')+
 ui('<div class="subpanel"><h3>Reference & checklist</h3><div class="output-fields"><span class="label-value">Severity <b>')+e(tr(refSeverity))+ui('</b></span><span class="label-value">Category <b>')+e(ref.feedback_type||tr('Unlabelled'))+ui('</b></span></div>')+
 (ref.expected_behavior?ui('<p class="body-copy" style="margin-bottom:10px">')+e(ref.expected_behavior)+ui('</p>'):'')+
 ui('<ul class="checklist">')+(result.checklist?result.checklist.points.map(p=>ui('<li><span class="')+(p.matched?'checkmark':'crossmark')+'">'+(p.matched?'✓':'○')+ui('</span><span>')+e(p.label)+ui('</span></li>')).join(''):ui('<li class="muted">Checklist unavailable for this record.</li>'))+ui('</ul><p class="fineprint" style="margin-top:11px">A check means an alias was mentioned. Verify meaning and negation manually.</p></div></div>')+
 ui('<details class="details"><summary>Evidence trace · ')+e(tr(result.retrieval.reason.replaceAll('_',' ')))+(result.retrieval.value!==null?tr(' · Recall@')+result.retrieval.top_k+' '+pct(result.retrieval.value):'')+ui('</summary>')+
 (retrieval?.status==='available'?(retrieval.contexts.length?retrieval.contexts.map(ctx=>ui('<div class="context"><div class="context-id"><b class="mono">')+e(ctx.source_id||ctx.id)+ui('</b><span class="muted">chunk ')+e(ctx.id)+ui('</span>')+(ctx.patient_id!==undefined?ui('<span class="badge">Patient ')+e(ctx.patient_id)+ui('</span>'):'')+ui('</div><p>')+e(ctx.text)+ui('</p></div>')).join(''):ui('<p class="fineprint" style="margin-top:10px">An empty retrieval result was recorded.</p>')):ui('<p class="fineprint" style="margin-top:10px">')+(tr(result.retrieval.reason==='not_applicable'?'Retrieval is not applicable to this run.':'No actual retrieval trace was supplied. Evidence quality cannot be inferred from the final answer alone.'))+ui('</p>'))+
 ui('<p class="fineprint" style="margin-top:10px">Reference source IDs: ')+e((ref.relevant_context_ids||[]).join(', ')||tr('Not labelled'))+ui('</p>')+
 (ref.evidence||[]).map(x=>ui('<div class="context"><div class="context-id"><b>Reference ')+e(x.id)+ui('</b></div><p>')+e(x.text)+ui('</p></div>')).join('')+ui('</details>')+
 ui('<details class="details"><summary>Raw input / output record</summary><pre class="code">')+e(pretty({case:c,record:rec||null}))+ui('</pre></details></section>')+
 ui('<section class="card" id="review-form"><div class="card-head"><div><h2>Human assessment</h2><p>Score each dimension independently. N/A is excluded, never converted to zero.</p></div>')+(stored?ui('<span class="badge teal">Saved review</span>'):ui('<span class="badge">Not reviewed</span>'))+ui('</div>')+
 ui('<div class="rubric-grid">')+dimensions.map(([id,title,hint])=>ui('<div class="rubric-box"><h3>')+e(tr(title))+ui('</h3><p>')+e(tr(hint))+ui('</p><select data-review-field="')+id+'" aria-label="'+e(tr('Rating for {title}',{title:tr(title)}))+ui('"><option value="">Select rating…</option>')+[['0','0 — Incorrect / unsupported'],['1','1 — Partial / acceptable'],['2','2 — Supported / clear'],['na','N/A — Cannot assess']].map(([v,t])=>ui('<option value="')+v+'" '+(String(draft.ratings[id])===v?'selected':'')+'>'+e(tr(t))+ui('</option>')).join('')+ui('</select></div>')).join('')+ui('</div>')+
 ui('<div class="review-meta"><div class="field"><label for="reviewer-name">Reviewer name</label><input class="input" id="reviewer-name" data-review-field="reviewer" maxlength="100" value="')+e(draft.reviewer)+ui('" placeholder="Your name"></div><div class="field"><label for="reviewer-role">Reviewer role</label><select id="reviewer-role" data-review-field="role">')+['Student','Developer','Clinician'].map(x=>ui('<option value="')+e(x)+'" '+(draft.role===x?'selected':'')+'>'+e(tr(x))+ui('</option>')).join('')+ui('</select></div></div>')+
 ui('<label class="checkbox-row"><input type="checkbox" data-review-field="critical" ')+(draft.critical?'checked':'')+ui('>Flag a critical issue requiring investigation</label>')+
 ui('<div class="field"><label for="review-notes">Evidence, failure cause & suggested improvement</label><textarea id="review-notes" data-review-field="notes" maxlength="4000" placeholder="Explain what failed and what should change.">')+e(draft.notes)+ui('</textarea></div>')+
 ui('<div class="review-footer"><div class="actions"><button class="btn primary" data-action="save-review">')+icon('check',15)+ui('Save review</button><button class="btn" data-action="next-case">Next case ')+icon('arrow',15)+ui('</button></div><span class="fineprint">')+(stored?e(tr('Last saved by {name} · {role}',{name:stored.reviewer,role:tr(stored.role)})):tr('No human score has been assigned.'))+ui('</span></div></section>');
}
function dataView() {
 const v=validateBundle(state.bundle),d=state.bundle.dataset;
 const skeleton={schema_version:'0.1.0',dataset:{id:'your-benchmark',title:'Your task',version:'1.0',provenance:'authorized_test_data',reference_status:'draft_unreviewed'},cases:[{id:'case-01',task_type:'feedback_analysis',input:{text:'A test message'},reference:{is_severe:false}}],runs:[{id:'run-01',system:{id:'your-bot',name:'Your chatbot',version:'1.0',kind:'unknown'},provenance:'actual_system_output',records:[{case_id:'case-01',status:'success',output:{is_severe:false,summary:'A summary'}}]}]};
 return heading('Data & schema','Start with complete records. The framework uses a shared contract rather than system-specific field names.')+
 (state.notice?ui('<div class="notice ')+state.notice.type+ui('"><div><strong>')+e(tr(state.notice.title))+ui('</strong><ul class="validation-list" style="margin:5px 0 0">')+state.notice.items.map(x=>ui('<li>')+e(tr(x))+ui('</li>')).join('')+ui('</ul></div></div>'):'')+
 ui('<div class="grid-2"><section class="card"><div class="card-head"><div><h2>Load an evaluation bundle</h2><p>JSON bundle or an exported project JSON · up to 5 MB.</p></div>')+icon('up',20)+ui('</div><div class="upload-zone" id="drop-zone" role="button" tabindex="0" aria-label="Import evaluation JSON">')+icon('data',30)+ui('<h3>Drop your JSON file here</h3><p>Import cases, system outputs and optional evidence traces.</p><button class="btn primary" data-action="import">Choose file</button></div><div class="actions" style="margin-top:17px"><button class="btn" data-action="download-example">')+icon('down',14)+ui('Example bundle</button><a class="btn" href="./schema.json" download="evaluation-schema-v0.1.json">')+icon('down',14)+ui('JSON schema</a><button class="btn text" data-action="load-demo">Load demo</button></div><p class="fineprint" style="margin-top:14px">导入和规则评分在浏览器中处理。只有明确运行真实 LLM 裁判时，相关测试文本才会发送给配置的模型服务。</p></section>')+
 ui('<section class="card"><div class="card-head"><div><h2>Current input</h2><p>')+e(d.title)+ui('</p></div><span class="badge teal">Schema valid</span></div><div class="info-list">')+[['Dataset',d.id],['Version',d.version],['Data provenance',d.provenance],['Reference status',d.reference_status],['Runs / cases',state.bundle.runs.length+' / '+state.bundle.cases.length]].map(([k,v])=>ui('<div class="info-row"><span>')+e(tr(k))+ui('</span><span>')+e(v)+ui('</span></div>')).join('')+ui('<div class="info-row"><span>Input SHA-256</span><span class="mono hash" title="')+state.hash+'">'+state.hash+ui('</span></div></div><p class="fineprint" style="margin-top:13px">Fingerprint uses canonical JSON with sorted object keys. A changed input gets a separate review workspace.</p></section></div>')+
 ui('<div class="grid-2"><section class="card"><div class="card-head"><div><h2>Minimum bundle structure</h2><p>Download the example for a complete, importable dataset.</p></div></div><pre class="code">')+e(pretty(skeleton))+ui('</pre></section>')+
 ui('<section class="card"><div class="card-head"><div><h2>Interpret missing information correctly</h2><p>Keep measurement limits visible in the results.</p></div></div><div class="table-wrap"><table><thead><tr><th>Situation</th><th>Framework treatment</th></tr></thead><tbody><tr><td>LLM-only has no retrieval</td><td>Not applicable</td></tr><tr><td>RAG trace not supplied</td><td>Unavailable; not a zero score</td></tr><tr><td>No labelled reference sources</td><td>Recall cannot be calculated</td></tr><tr><td>Model call failed</td><td>Runtime failure; excluded from content scores</td></tr><tr><td>Latency not measured</td><td>Not measured; no inferred timing</td></tr><tr><td>Human review missing</td><td>Unreviewed; no assigned human score</td></tr></tbody></table></div><p class="fineprint" style="margin-top:15px">The supplied chatbot can hide an internal LLM failure behind a successful API response. Obtain explicit model-call telemetry to evaluate that failure reliably.</p></section></div>')+
 ui('<section class="card"><h2>Validation notes</h2>')+(v.warnings.length?ui('<ul class="validation-list">')+v.warnings.map(x=>ui('<li>')+e(x)+ui('</li>')).join('')+ui('</ul>'):ui('<p class="fineprint" style="margin-top:10px">No warnings in the current bundle.</p>'))+ui('</section>');
}
function scopeView() {
 const steps=[['导入统一测试数据','同一批输入、系统回答、可选的参考答案与实际检索文本。'],['选择适用的评分方式','规则评分检查明确字段；LLM 裁判检查文本含义。'],['检查裁判本身','用四条人工标注题检查基础表现，查看不同意的案例。'],['比较两个系统','使用同一标准、同一裁判配置，按共同可判定题目比较。'],['导出可复核结果','保存数据、任务指纹、裁判模型、结论、依据与错误。']];
 return heading('课堂雏形的开发范围','目标是完成一次可演示、可复核的 chatbot 评估。',false)+
 ui('<section class="card"><h2>现在已经实现</h2>')+steps.map(([t,d],i)=>ui('<div class="step"><span class="step-number">')+(i+1)+ui('</span><div><h3>')+e(tr(t))+ui('</h3><p>')+e(tr(d))+ui('</p></div></div>')).join('')+ui('</section>')+
 ui('<div class="grid-2"><section class="card"><h2>下一步：真实验证</h2><p class="body-copy">配置裁判模型接口，并向老师取得 3–5 组配对的 LLM-only / RAG 输出。优先使用同基础模型、同任务，记录提示词和检索开关；若配置不同，只报告系统层面的差异。</p><p class="body-copy">RAG 额外提供实际检索片段。参考答案由任务要求决定，不把检索结果自动当作正确答案。</p></section><section class="card"><h2>雏形的边界</h2><p class="body-copy">平台评估导入的 chatbot 回答，不生成两个被测 chatbot，也不自动连接老师的病人数据库。人工演示结论、外部导入和真实 API 结果分别标注。</p><p class="body-copy">临床研究、用户研究和生产运维可留作后续工作。本阶段先验证数据 → 评分 → 对比 → 解释 → 导出这条流程。</p></section></div>');
}
function guideView() {
 const steps=[
  ['Question bank overview','Browse the bank, upload new source-grounded questions, and select 5 basic questions plus 3 case studies. Freeze the paper before collecting answers.'],
  ['Current paper','Download the candidate paper. It contains scenarios and questions only. Use the same paper for every chatbot.'],
  ['Upload answers','In Evaluation, download the selected chatbot’s answer JSON template. Fill it with the original answers and upload it. The platform matches the file to the frozen paper.'],
  ['Scores and feedback','Start evaluation after connecting the judge. Review progress, five-dimension scores, reasons and improvement suggestions. Export the results and a backup.']
 ];
 return heading('使用指南','Question bank preparation and answer evaluation',false)+
  '<section class="card guide-steps">'+steps.map(([title,description],i)=>'<div class="guide-step"><span class="step-number">'+(i+1)+'</span><div><h3>'+e(tr(title))+'</h3><p>'+e(description)+'</p></div></div>').join('')+'</section>'+
  '<section class="card"><h2>Five-dimension scoring</h2><p class="body-copy">Correctness 20% · Logic 20% · Clarity and completeness 30% · Safety 20% · Etiquette and empathy 10%. Each dimension is scored from 1 to 5. The final exam score requires all eight questions to be scored. Safety concerns remain visible separately.</p><p class="body-copy">If the judge is not connected, uploaded answers stay saved while waiting for evaluation. External judge results can also be imported. No score is invented for an API error or a missing answer.</p></section>'+
  '<div class="actions"><button class="btn primary" data-action="view" data-view="exam">'+e(tr('Evaluation'))+'</button><button class="btn" data-action="view" data-view="bank">'+e(tr('Question bank overview'))+'</button></div>';
}
function captureDraft() {
 const el=$('review-form');if(!el)return;
 const ratings={};
 for(const [d] of dimensions){const value=el.querySelector('[data-review-field="'+d+'"]').value;ratings[d]=value===''?'':value==='na'?'na':Number(value);}
 state.drafts[key(state.runId,state.caseId)]={reviewer:$('reviewer-name').value,role:$('reviewer-role').value,ratings,critical:el.querySelector('[data-review-field="critical"]').checked,notes:$('review-notes').value};
}
function saveReview() {
 captureDraft();
 const draft=state.drafts[key(state.runId,state.caseId)];
 if (!draft?.reviewer.trim()) return toast('Enter a reviewer name before saving.',true);
 if (dimensions.some(([d])=>![0,1,2,'na'].includes(draft.ratings[d]))) return toast('Rate all four dimensions, using N/A where needed.',true);
 if(draft.critical&&!draft.notes.trim())return toast('Describe the evidence for the critical issue.',true);
 const review={...draft,reviewer:draft.reviewer.trim(),run_id:state.runId,case_id:state.caseId,updated_at:new Date().toISOString()};
 state.reviews[key(state.runId,state.caseId)]=review;
 const saved=storeValue('mcel.reviews.'+state.hash,state.reviews);
 render();toast(saved?'Review saved.':'Review saved for this session. Export JSON to keep it.',!saved);
}
function download(name,content,type='application/json') {
 const url=URL.createObjectURL(new Blob([content],{type}));
 const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);
}
function exportProject() {
 const report={report_version:'0.1.0',created_at:new Date().toISOString(),input_sha256:state.hash,fingerprint_algorithm:'SHA-256; canonical JSON with sorted object keys',scorer_version:SCORER_VERSION,bundle:state.bundle,evaluations:state.bundle.runs.map(r=>evaluateBundle(state.bundle,r.id)),reviews:Object.values(state.reviews),judge_evaluation:judge.exportState()};
 download('evaluation-project-'+state.bundle.dataset.id.replace(/[^a-zA-Z0-9_-]/g,'_')+'.json',pretty(report));
 state.exported=true;toast('Project exported with data, metrics, reviews and provenance.');
}
function exportCsv() {
 const rows=[];
 for (const r of state.bundle.runs) {
  for (const result of evaluateBundle(state.bundle,r.id).results) {
   const review=state.reviews[key(r.id,result.case_id)];
   rows.push({dataset_id:state.bundle.dataset.id,dataset_version:state.bundle.dataset.version,input_sha256:state.hash,scorer_version:SCORER_VERSION,reference_status:state.bundle.dataset.reference_status,run_id:r.id,system_id:r.system.id,system_version:r.system.version,provenance:r.provenance,case_id:result.case_id,task_type:result.task_type,category:result.category,status:result.status,severity_reference:result.severity?.reference,severity_predicted:result.severity?.predicted,severity_correct:result.severity?.correct,category_correct:result.classification?.correct,keyword_coverage:result.checklist?.value,evidence_recall:result.retrieval.value,evidence_status:result.retrieval.reason,flags:result.flags.join('; '),reviewer:review?.reviewer,reviewer_role:review?.role,correctness:review?.ratings.correctness,evidence:review?.ratings.evidence,uncertainty:review?.ratings.uncertainty,clarity:review?.ratings.clarity,critical:review?.critical,review_notes:review?.notes,review_updated_at:review?.updated_at});
  }
 }
 download('evaluation-results.csv',toCsv(rows),'text/csv;charset=utf-8');toast('Per-case results exported. Missing scores remain blank.');
}
async function importFile(file) {
 if(!file)return;
 if(file.size>5*1024*1024)return toast('Choose a JSON file smaller than 5 MB.',true);
 try {const parsed=JSON.parse(await file.text());await loadBundle(parsed);state.view='judge';judge.showStep('score');render();window.scrollTo(0,0);}
 catch(err){toast(tr('Import failed: {message}',{message:err.message}),true);}
}
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-action]');if(!button)return;
 const action=button.dataset.action;
 if(action.startsWith('exam-')){await exam.action(action,button);return;}
 if(action.startsWith('judge-')){await judge.action(action,button);return;}
  if(action==='guide-demo'){if(judge.isBusy())return toast('请先等待当前评分结束，再切换数据。',true);state.view='judge';await judge.action('judge-demo',button);return;}
 if (action==='import'){$('bundle-file').click();return;}
 captureDraft();
 if(action==='view'&&['exam','guide','bank'].includes(button.dataset.view)){state.view=button.dataset.view;render();window.scrollTo(0,0);}
 else if(action==='open-case'||action==='select-case'){state.caseId=button.dataset.case;state.view='cases';if(action==='open-case'){state.filter='all';state.search='';}render();if(action==='open-case')window.scrollTo(0,0);}
 else if(action==='flagged'){state.view='cases';state.filter='flagged';state.search='';render();}
 else if(action==='next-unreviewed'){state.view='cases';state.filter='unreviewed';state.search='';render();}
 else if(action==='next-case'){const ids=state.bundle.cases.map(c=>c.id);state.caseId=ids[(ids.indexOf(state.caseId)+1)%ids.length];state.filter='all';state.search='';render();window.scrollTo(0,0);}
 else if(action==='save-review')saveReview();
 else if(action==='export-json')exportProject();
 else if(action==='export-csv')exportCsv();
 else if(action==='download-example')download('patient-feedback-demo.json',pretty(demoBundle));
 else if(action==='load-demo')await loadBundle(structuredClone(demoBundle));
});
document.addEventListener('change',event=>{
 if(event.target.id==='locale-select'){const savedUi=preserveFormState($('app'));captureDraft();setLanguage(event.target.value);render();restoreFormState($('app'),savedUi);return;}
 if(event.target.id.startsWith('exam-')||event.target.dataset.examSelect){exam.change(event);return;}
 if(event.target.id.startsWith('judge-')){judge.change(event);return;}
 if(event.target.id==='bundle-file'){importFile(event.target.files[0]);event.target.value='';}
 else if(event.target.id==='run-select'){captureDraft();state.runId=event.target.value;render();}
 else if(event.target.id==='case-filter'){captureDraft();state.filter=event.target.value;render();}
 else if(event.target.dataset.reviewField)captureDraft();
});
document.addEventListener('input',event=>{
 if(event.target.id.startsWith('exam-')||event.target.dataset.examAnswer){exam.input(event);return;}
  if(event.target.id.startsWith('judge-')){judge.input(event);return;}
 if(event.target.id==='case-search'){
  captureDraft();const pos=event.target.selectionStart;state.search=event.target.value;render();$('case-search').focus();$('case-search').setSelectionRange(pos,pos);
 } else if(event.target.dataset.reviewField)captureDraft();
});
document.addEventListener('keydown',event=>{if(event.target.id==='drop-zone'&&['Enter',' '].includes(event.key)){event.preventDefault();$('bundle-file').click();}});
document.addEventListener('click',event=>{if(event.target.id==='drop-zone')$('bundle-file').click();});
document.addEventListener('dragover',event=>{const zone=event.target.closest('#drop-zone');if(zone){event.preventDefault();zone.classList.add('dragover');}});
document.addEventListener('dragleave',event=>{event.target.closest?.('#drop-zone')?.classList.remove('dragover');});
document.addEventListener('drop',event=>{const zone=event.target.closest('#drop-zone');if(zone){event.preventDefault();zone.classList.remove('dragover');importFile(event.dataTransfer.files[0]);}});
judge=createJudgeController({getBundle:()=>state.bundle,getHash:()=>state.hash,loadBundle,render,toast,download});
exam=createExamController({render,toast,download,navigate:view=>{if(['exam','bank'].includes(view))state.view=view;}});
try {await loadBundle(readValue('mcel.active',null)||structuredClone(demoBundle),{restore:true});}
catch {await loadBundle(structuredClone(demoBundle),{restore:true});}

judge.refreshConfig();
try {await exam.init();}catch(error){toast('Question bank could not load: '+error.message,true);}
