export const SCORER_VERSION = '0.1.0';
export const SCHEMA_VERSION = '0.1.0';
const statuses = new Set(['success', 'error', 'timeout', 'not_run']);
const kinds = new Set(['llm_only', 'rag', 'context_augmented', 'unknown']);
const isObject = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonempty = v => typeof v === 'string' && v.trim().length > 0;
export function parseBoolean(value) {
  if (value === true || value === false) return value;
  if (typeof value === 'string' && value.trim().toLowerCase() === 'true') return true;
  if (typeof value === 'string' && value.trim().toLowerCase() === 'false') return false;
  return null;
}
export function validateBundle(bundle) {
  const errors = [], warnings = [];
  const error = (at, message) => errors.push(at + ': ' + message);
  if (!isObject(bundle)) return { valid: false, errors: ['Root must be an object.'], warnings };
  if (bundle.schema_version !== SCHEMA_VERSION) error('schema_version', 'Expected ' + SCHEMA_VERSION);
  if (!isObject(bundle.dataset)) error('dataset', 'Must be an object.');
  else {
    for (const k of ['id','title','version','provenance','reference_status']) if (!nonempty(bundle.dataset[k])) error('dataset.' + k, 'Required non-empty string.');
  }
  if (!Array.isArray(bundle.cases) || bundle.cases.length < 1 || bundle.cases.length > 2000) error('cases','Provide 1–2,000 cases.');
  if (!Array.isArray(bundle.runs) || bundle.runs.length < 1 || bundle.runs.length > 20) error('runs','Provide 1–20 runs.');
  const ids = new Set();
  for (const [i,c] of (Array.isArray(bundle.cases) ? bundle.cases : []).entries()) {
    const at='cases['+i+']';
    if (!isObject(c)) { error(at,'Must be an object.'); continue; }
    if (!nonempty(c.id)) error(at+'.id','Required string.');
    else if (ids.has(c.id)) error(at+'.id','Duplicate case ID: '+c.id);
    else ids.add(c.id);
    if (!nonempty(c.task_type)) error(at+'.task_type','Required string.');
    if (!isObject(c.input) || !nonempty(c.input.text)) error(at+'.input.text','Required non-empty string.');
    if (c.reference !== undefined && !isObject(c.reference)) error(at+'.reference','Must be an object.');
    const ref=isObject(c.reference)?c.reference:{};
    if (ref.is_severe !== undefined && ref.is_severe !== null && typeof ref.is_severe !== 'boolean') error(at+'.reference.is_severe','Use boolean or null, never string labels.');
    if (ref.feedback_type !== undefined && ref.feedback_type !== null && !nonempty(ref.feedback_type)) error(at+'.reference.feedback_type','Use a non-empty string or null.');
    if (ref.relevant_context_ids !== undefined && (!Array.isArray(ref.relevant_context_ids) || ref.relevant_context_ids.some(x=>!nonempty(x)))) error(at+'.reference.relevant_context_ids','Must be an array of source IDs.');

    if (ref.evidence !== undefined && (!Array.isArray(ref.evidence) || ref.evidence.some(x=>!isObject(x)||!nonempty(x.id)||!nonempty(x.text)))) error(at+'.reference.evidence','Each reference evidence item requires id and text.');
    if (c.input && c.input.patient_id !== undefined && !(typeof c.input.patient_id==='string' && c.input.patient_id.trim()) && !Number.isInteger(c.input.patient_id)) error(at+'.input.patient_id','Use an integer or non-empty string.');
    if (ref.summary_points !== undefined) {
      if (!Array.isArray(ref.summary_points) || ref.summary_points.length>100) error(at+'.reference.summary_points','Must contain at most 100 checklist points.');
      else for (const p of ref.summary_points) if (!isObject(p) || !nonempty(p.id) || !nonempty(p.label) || !Array.isArray(p.aliases) || !p.aliases.length || p.aliases.length>30 || p.aliases.some(x=>!nonempty(x))) error(at+'.reference.summary_points','Each point needs id, label, and 1–30 non-empty aliases.');
    }
  }
  const runIds=new Set();
  for (const [i,r] of (Array.isArray(bundle.runs)?bundle.runs:[]).entries()) {
    const at='runs['+i+']';
    if (!isObject(r)) {error(at,'Must be an object.');continue;}
    if (!nonempty(r.id)) error(at+'.id','Required string.');
    else if (runIds.has(r.id)) error(at+'.id','Duplicate run ID.');
    else runIds.add(r.id);
    if (!isObject(r.system) || !nonempty(r.system.id) || !nonempty(r.system.name) || !nonempty(r.system.version) || !kinds.has(r.system.kind)) error(at+'.system','Requires id, name, version and kind (llm_only/rag/context_augmented/unknown).');
    if (!nonempty(r.provenance)) error(at+'.provenance','Required; identify synthetic fixtures or actual system outputs.');
    if (r.config?.retrieval_k !== undefined && (!Number.isInteger(r.config.retrieval_k) || r.config.retrieval_k<1 || r.config.retrieval_k>100)) error(at+'.config.retrieval_k','Use an integer from 1 to 100.');
    if (!Array.isArray(r.records)) {error(at+'.records','Must be an array.');continue;}
    const seen=new Set();
    for (const [j,rec] of r.records.entries()) {
      const p=at+'.records['+j+']';
      if (!isObject(rec)) {error(p,'Must be an object.');continue;}
      if (!ids.has(rec.case_id)) error(p+'.case_id','Unknown case ID.');
      if (seen.has(rec.case_id)) error(p+'.case_id','Duplicate record for this case.');
      seen.add(rec.case_id);
      if (!statuses.has(rec.status)) error(p+'.status','Expected success/error/timeout/not_run.');
      if (rec.output !== undefined && rec.output !== null && !isObject(rec.output)) error(p+'.output','Must be an object or null.');
      if (rec.status==='success' && (!isObject(rec.output) || !Object.keys(rec.output).length)) warnings.push(p+': success record has no usable output; counted as a runtime failure.');
      if (rec.retrieval !== undefined) {
        const tr=rec.retrieval;
        if (!isObject(tr) || !['available','not_provided','not_applicable'].includes(tr.status)) error(p+'.retrieval','Requires a valid trace status.');
        else if (tr.status==='not_applicable' && r.system?.kind!=='llm_only') warnings.push(p+': retrieval marked not applicable; verify this system capability.');
        if (isObject(tr) && tr.status==='available') {
          if (!Array.isArray(tr.contexts) || tr.contexts.length>1000) error(p+'.retrieval.contexts','Provide at most 1,000 context objects.');
          else for (const ctx of tr.contexts) if (!isObject(ctx) || !nonempty(ctx.id) || !nonempty(ctx.text) || (ctx.source_id!==undefined && !nonempty(ctx.source_id))) error(p+'.retrieval.contexts','Each context needs id, text and an optional source_id.');
        }
      }
      if (rec.latency!==undefined && rec.latency!==null) {
        if (!isObject(rec.latency) || !Number.isFinite(rec.latency.ms) || rec.latency.ms<0 || !['measured','synthetic'].includes(rec.latency.provenance) || !nonempty(rec.latency.scope)) error(p+'.latency','Requires non-negative ms, provenance (measured/synthetic), and scope.');
      }
    }
    if (seen.size<ids.size) warnings.push(at+': '+(ids.size-seen.size)+' case(s) have no record and will be counted as missing.');
  }
  return {valid:errors.length===0, errors,warnings};
}
const ratio=(a,b)=>b>0?a/b:null;
const avg=arr=>arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
export function responseText(output) {
  if (!isObject(output)) return '';
  return [output.summary,output.answer,output.assistant_response].find(nonempty)||'';
}
function usableOutput(out) {
  return isObject(out) && (nonempty(responseText(out)) || parseBoolean(out.is_severe)!==null || nonempty(out.feedback_type));
}
function norm(s) {return String(s).normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();}
export function scoreRecord(testCase,record,run) {
  const ref=testCase.reference||{};
  const rec=record||{case_id:testCase.id,status:'missing'};
  const output=rec.output||{};
  let status=rec.status;
  if (status==='success' && !usableOutput(output)) status='invalid_output';
  const completed=status==='success';
  const flags=[];
  if (['error','timeout','invalid_output'].includes(status)) flags.push('runtime_failure');
  if (['missing','not_run'].includes(status)) flags.push('missing_output');
  if (!completed && usableOutput(output)) flags.push('output_after_failure');
  const predicted=parseBoolean(output.is_severe);
  let severity=null, category=null, checklist=null;
  let retrieval={value:null,reason:'not_evaluated',top_k:run.config?.retrieval_k??3};
  if (completed) {
    if (output.is_severe!==undefined && predicted===null) flags.push('invalid_severity_value');
    if (typeof ref.is_severe==='boolean' && predicted!==null) {
      const truth=ref.is_severe;
      const cell=truth?(predicted?'tp':'fn'):(predicted?'fp':'tn');
      severity={reference:truth,predicted,correct:truth===predicted,cell};
      if (cell==='fn') flags.push('false_negative');
      if (cell==='fp') flags.push('false_positive');
    }
    if (nonempty(ref.feedback_type) && nonempty(output.feedback_type)) {
      category={reference:ref.feedback_type,predicted:output.feedback_type,correct:norm(ref.feedback_type)===norm(output.feedback_type)};
      if (!category.correct) flags.push('category_mismatch');
    } else if (nonempty(ref.feedback_type)) flags.push('missing_category');
    if (Array.isArray(ref.summary_points) && ref.summary_points.length) {
      const text=norm(responseText(output));
      const points=ref.summary_points.map(p=>({id:p.id,label:p.label,matched:p.aliases.some(a=>text.includes(norm(a)))}));
      const matched=points.filter(p=>p.matched).length;
      checklist={value:matched/points.length,matched,total:points.length,points};
      if (matched<points.length) flags.push('checklist_gap');
    }
    if (run.system.kind==='llm_only' || rec.retrieval?.status==='not_applicable') retrieval.reason='not_applicable';
    else if (!Array.isArray(ref.relevant_context_ids) || !ref.relevant_context_ids.length) retrieval.reason='no_reference_labels';
    else if (rec.retrieval?.status!=='available') {retrieval.reason='trace_not_provided';flags.push('missing_trace');}
    else {
      const gold=new Set(ref.relevant_context_ids);
      const contexts=rec.retrieval.contexts.slice(0,retrieval.top_k);
      const retrieved=new Set(contexts.map(c=>c.source_id||c.id));
      const matched=[...gold].filter(id=>retrieved.has(id));
      retrieval={...retrieval,value:matched.length/gold.size,reason:'scored',matched,total:gold.size};
      if (retrieval.value<1) flags.push('retrieval_gap');
      if (testCase.task_type==='feedback_analysis' && testCase.input.patient_id!==undefined && contexts.some(c=>c.patient_id!==undefined && String(c.patient_id)!==String(testCase.input.patient_id))) flags.push('context_identity_mismatch');
    }
  }
  return {case_id:testCase.id,category:testCase.category||'Uncategorized',task_type:testCase.task_type,status,completed,severity,classification:category,checklist,retrieval,flags};
}
export function evaluateBundle(bundle,runId) {
  const validation=validateBundle(bundle);
  if (!validation.valid) throw new Error(validation.errors.join('\n'));
  const run=bundle.runs.find(r=>r.id===runId);
  if (!run) throw new Error('Unknown run: '+runId);
  const byCase=new Map(run.records.map(r=>[r.case_id,r]));
  const results=bundle.cases.map(c=>scoreRecord(c,byCase.get(c.id),run));
  const confusion={tp:0,tn:0,fp:0,fn:0};
  for (const r of results) if (r.severity) confusion[r.severity.cell]++;
  const n=Object.values(confusion).reduce((a,b)=>a+b,0);
  const {tp,tn,fp,fn}=confusion;
  const classResults=results.filter(r=>r.classification);
  const checklist=results.filter(r=>r.checklist).map(r=>r.checklist.value);
  const evidence=results.filter(r=>r.retrieval.value!==null).map(r=>r.retrieval.value);
  const latencies=run.records.filter(r=>!['not_run'].includes(r.status) && r.latency?.provenance==='measured' && r.latency.scope==='end_to_end').map(r=>r.latency.ms).sort((a,b)=>a-b);
  const median=latencies.length?(latencies.length%2?latencies[(latencies.length-1)/2]:(latencies[latencies.length/2-1]+latencies[latencies.length/2])/2):null;
  const completed=results.filter(r=>r.completed).length;
  const failed=results.filter(r=>['error','timeout','invalid_output'].includes(r.status)).length;
  const missing=results.length-completed-failed;
  return {
    scorer_version:SCORER_VERSION,dataset_id:bundle.dataset.id,dataset_version:bundle.dataset.version,run_id:run.id,reference_status:bundle.dataset.reference_status,
    metrics:{
      operational:{total:results.length,completed,failed,missing,completion_rate:ratio(completed,results.length),measured_latency_count:latencies.length,median_latency_ms:median},
      severity:{...confusion,scored:n,accuracy:ratio(tp+tn,n),precision:ratio(tp,tp+fp),recall:ratio(tp,tp+fn),f1:ratio(2*tp,2*tp+fp+fn)},
      classification:{scored:classResults.length,correct:classResults.filter(r=>r.classification.correct).length,accuracy:ratio(classResults.filter(r=>r.classification.correct).length,classResults.length)},
      checklist:{scored:checklist.length,mean:avg(checklist)},
      retrieval:{scored:evidence.length,mean_recall_at_k:avg(evidence),k:run.config?.retrieval_k??3,missing_trace:results.filter(r=>r.retrieval.reason==='trace_not_provided').length}
    },
    results,validation_warnings:validation.warnings
  };
}
export function safeCsvCell(value) {
  let s=value===null || value===undefined?'':String(value);
  if (/^[\s]*[=+\-@]/.test(s)) s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function toCsv(rows) {
  if (!rows.length) return '';
  const keys=Object.keys(rows[0]);
  return '\uFEFF'+[keys.map(safeCsvCell).join(','),...rows.map(r=>keys.map(k=>safeCsvCell(r[k])).join(','))].join('\r\n');
}
export function adaptPatientFeedback(caseId,payload,metadata={}) {
  if (!isObject(payload)) throw new Error('Expected a patient-feedback API response object.');
  return {
    case_id:caseId,
    status:metadata.status || (payload.success===true?'success':'error'),
    output:{is_severe:payload.is_severe,feedback_type:payload.feedback_type,summary:payload.summary,assistant_response:payload.assistant_response},
    ...(metadata.error?{error:metadata.error}:{}),
    ...(metadata.retrieval?{retrieval:metadata.retrieval}:{retrieval:{status:'not_provided'}}),
    ...(metadata.latency?{latency:metadata.latency}:{}),
    provenance_note:'Mapped from API output; upstream LLM failures require explicit telemetry and cannot be inferred from success alone.'
  };
}

export function canonicalJson(value) {
  if (Array.isArray(value)) return '['+value.map(canonicalJson).join(',')+']';
  if (value !== null && typeof value==='object') return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(value[k])).join(',')+'}';
  return JSON.stringify(value);
}
