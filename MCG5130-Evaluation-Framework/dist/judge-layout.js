import {translate as tr, translateHtml as ui} from './i18n.js';
import {RUBRICS,JUDGE_VERSION,summarizeJudge,matchedJudgeComparison} from './judge.js';

const e=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const pct=v=>v===null||v===undefined?'—':(v*100).toFixed(1)+'%';
const verdictName={pass:'通过',fail:'不通过',cannot_judge:'无法判断',error:'评分出错',pending:'待评分',skipped:'跳过'};
const originName={live_llm:'真实 API 调用',imported_llm:'导入结果 · 来源自行声明',demo_fixture:'人工编写的演示结论'};

export function renderJudgeWorkspace({s,bundle,rows,origin,groups,detailView}) {
 const disabled=s.busy?'disabled':'',ready=!!s.config?.configured;
 const available=s.jobs.filter(j=>j.status==='ready');
 const summary=summarizeJudge(s.jobs,rows,origin);
 const draft=id=>e(s.draft[id]||'');
 const button=(action,label,primary=false,attrs='')=>'<button class="btn'+(primary?' primary':'')+'" data-action="'+action+'" '+attrs+'>'+e(tr(label))+'</button>';
 const stepButton=(step,label,primary=false)=>button('judge-step',label,primary,'data-step="'+step+'"');

 function datasetStrip() {
  return ui('<div class="dataset-strip"><div class="dataset-name"><span class="field-caption">当前数据</span><strong dir="auto">')+e(bundle.dataset.title)+ui('</strong></div><div class="dataset-meta"><span>')+e(tr('{cases} 道题 · {runs} 个系统',{cases:bundle.cases.length,runs:bundle.runs.length}))+ui('</span>')+(bundle.dataset.provenance==='synthetic'?ui('<span class="badge amber">演示数据</span>'):ui('<span class="badge teal">已导入</span>'))+ui('</div></div>');
 }
 function prepareView() {
  return ui('<section class="sample-banner"><div><h2>第一次使用？先看一个样例</h2><p>无需连接模型。查看两个 chatbot 的回答，以及人工编写的演示评分。</p></div>')+button('judge-demo','体验标注样例',false,disabled)+ui('</section>')+
   ui('<section class="card prepare-card"><div class="card-head"><div><h2>粘贴问题与回答</h2><p>将同一个输入和两个 chatbot 的回答放在一起。也可以只测试一种。</p></div></div>')+
   ui('<div class="field"><label for="judge-new-input">原始文本 / 问题</label><textarea id="judge-new-input" rows="3" maxlength="20000" placeholder="摘要任务填写原文；问答任务填写问题。" ')+disabled+'>'+draft('judge-new-input')+ui('</textarea></div>')+
   ui('<div class="judge-paste-grid"><div class="field"><label for="judge-new-left">LLM-only 回答</label><textarea id="judge-new-left" rows="4" maxlength="12000" placeholder="粘贴 LLM-only chatbot 的回答" ')+disabled+'>'+draft('judge-new-left')+ui('</textarea></div><div class="field"><label for="judge-new-right">RAG 回答</label><textarea id="judge-new-right" rows="4" maxlength="12000" placeholder="粘贴 RAG chatbot 的回答" ')+disabled+'>'+draft('judge-new-right')+ui('</textarea></div></div>')+
   ui('<div class="field"><label for="judge-new-reference">参考答案（问答评估时需要）</label><textarea id="judge-new-reference" rows="2" maxlength="20000" placeholder="填写独立参考答案或预期行为；摘要任务可留空。" ')+disabled+'>'+draft('judge-new-reference')+ui('</textarea></div>')+
   ui('<details class="details" id="prepare-evidence"><summary>补充 RAG 检索片段（可选）</summary><div class="field"><label for="judge-new-evidence">RAG 实际检索片段（可选）</label><textarea id="judge-new-evidence" rows="3" maxlength="20000" placeholder="仅填写 chatbot 实际使用的片段；没有就留空" ')+disabled+'>'+draft('judge-new-evidence')+ui('</textarea></div><p class="fineprint">仅在评估 RAG 证据支持度时需要。检索片段不自动视为正确答案。</p></details>')+
   ui('<div class="form-bottom"><p class="fineprint">建立新测试会切换当前数据。需要保留现有工作时，请先导出项目。</p>')+button('judge-create','建立测试，下一步',true,disabled)+ui('</div></section>')+
   ui('<section class="card compact-card"><div class="batch-row"><div><h3>已有测试数据？</h3><p class="fineprint">导入 JSON 批量测试，或继续使用上方显示的当前数据。</p></div><div class="actions">')+button('judge-example','下载数据样例')+button('import','导入测试数据',false,disabled)+stepButton('score','使用当前数据，下一步')+ui('</div></div></section>');
 }
 function externalTools() {
  return ui('<details class="card advanced-panel" id="judge-external"><summary>其他评分方式与工具</summary><div class="advanced-content"><h3>没有 API？使用外部评分结果</h3><p class="body-copy">任务包包含每条题目的提示词、固定规则、任务 ID 和结果格式。把任务交给外部 LLM，按包内格式返回 JSON；导入结果会标记为来源自行声明。</p><div class="actions">')+
   button('judge-tasks','下载评估任务包',false,disabled)+button('judge-import-file','导入裁判结果 JSON',false,disabled)+
   ui('</div><div class="field"><label for="judge-paste">或粘贴结果 JSON</label><textarea id="judge-paste" rows="4" placeholder="粘贴 eval-lab-judge-results-v1 格式的结果" ')+disabled+'>'+draft('judge-paste')+ui('</textarea></div>')+button('judge-import-paste','校验并导入',false,disabled)+
   ui('<p class="fineprint">指纹不匹配、重复任务或不属于原文的引用会被拒绝。导入不会自动发送模型请求。</p><div class="advanced-divider"><h3>检查裁判本身</h3><p class="body-copy">载入四条带人工预期的测试题，运行评分后检查分歧。自检题会替换当前数据。</p>')+button('judge-calibration','载入裁判自检题',false,disabled)+ui('</div></div></details>');
 }
 function scoreView() {
  const blocked=!ready?tr('尚未连接裁判模型。可以先体验样例，或在下方导入外部评分结果。'):!available.length?tr('当前标准下没有可评分记录。请检查参考答案或检索片段。'):!s.allowed?tr('勾选下方选项后，即可运行评分。'):tr('准备就绪，可以开始评分。');
  return ui('<div class="score-grid"><section class="card"><div class="card-head"><div><h2>选择评分标准</h2><p>每次评估检查一个明确的问题。</p></div></div><div class="field"><label for="judge-rubric">评分标准</label><select id="judge-rubric" ')+disabled+'>'+Object.values(RUBRICS).map(r=>'<option value="'+r.id+'" '+(r.id===s.rubric?'selected':'')+'>'+e(tr(r.name))+'</option>').join('')+ui('</select></div><p class="rubric-description">')+e(tr(RUBRICS[s.rubric].description))+ui('</p><div class="eligibility"><strong>')+e(tr('Eligible {eligible} / {total} records',{eligible:available.length,total:s.jobs.length}))+ui('</strong><span>')+e(tr('依据：'))+e(tr(RUBRICS[s.rubric].source))+ui('</span></div><details class="details" id="judge-rules"><summary>查看固定评分规则</summary><p class="body-copy">')+e(tr(RUBRICS[s.rubric].guideline))+ui('</p><p class="fineprint">通过 / 不通过 / 无法判断；不向裁判发送系统名称或人工预期标签。prompt ')+JUDGE_VERSION+' · rubric '+RUBRICS[s.rubric].version+ui('</p></details></section>')+
   ui('<section class="card run-card"><div class="card-head"><div><h2>运行评估</h2><p>由裁判模型独立检查每条回答。</p></div><span class="badge ')+(ready?'teal':'amber')+'">'+e(tr(ready?'已连接':s.config?'未连接':'检查中'))+ui('</span></div><p class="connection-note">')+e(blocked)+ui('</p>')+
   (ready?ui('<p class="fineprint">')+e(tr('模型：'))+e(s.config.model)+ui('</p><label class="checkbox-row"><input id="judge-allow" type="checkbox" ')+(s.allowed?'checked':'')+' '+disabled+ui('>将当前可评估文本发送给 OpenAI API 进行评分</label>'):'')+
   ui('<div class="actions run-actions">')+button('judge-run','开始评分',true,!ready||!s.allowed||s.busy||!available.length?'disabled':'')+(!s.busy?button('judge-refresh','检查连接'):'')+ui('</div><p class="fineprint">')+e(tr(s.progress||'模型调用按 API 账户计费。已有成功结果会保留；重跑单条需明确点击。'))+
   ui('</p><details class="details" id="judge-connection"><summary>模型连接详情</summary><p class="body-copy">')+e(tr(s.config?.message||'正在检查服务端配置…'))+ui('</p></details></section></div>')+
   ui('<div class="step-footer">')+stepButton('prepare','返回数据')+stepButton('results',rows.length?'查看已有结果':'查看待评分条目')+ui('</div>')+externalTools();
 }
 function jobsTable() {
  return ui('<div class="table-wrap"><table class="judge-table"><thead><tr><th>题目</th><th>系统</th><th>结论</th><th>理由 / 状态</th><th></th></tr></thead><tbody>')+s.jobs.map(job=>{
   const result=rows.find(r=>r.job_id===job.id),status=job.status==='skipped'?'skipped':result?.status==='completed'?result.decision.verdict:result?.status==='error'?'error':'pending';
   return '<tr><td><b>'+e(job.case_id)+'</b></td><td>'+e(bundle.runs.find(r=>r.id===job.run_id).system.name)+'</td><td><span class="badge '+(status==='pass'?'teal':status==='fail'||status==='error'?'red':'amber')+'">'+e(tr(verdictName[status]))+'</span></td><td class="judge-reason">'+e(result?.decision?.reason||tr(result?.error||job.skip_reason||'尚未评分'))+'</td><td>'+button('judge-detail','查看',false,'data-job="'+job.id+'"')+'</td></tr>';
  }).join('')+'</tbody></table></div>';
 }
 function comparison() {
  const matched=s.right&&s.left!==s.right?matchedJudgeComparison(s.jobs,rows,s.left,s.right,origin):null;
  return ui('<section class="card"><div class="card-head"><div><h2>系统表现</h2><p>通过率仅包含有明确通过或不通过结论的记录。</p></div></div><div class="table-wrap"><table><thead><tr><th>被测系统</th><th>已判定 / 全部</th><th>通过 / 不通过</th><th>通过率</th><th>已判定覆盖率</th></tr></thead><tbody>')+
   bundle.runs.map(r=>{const m=summarizeJudge(s.jobs.filter(j=>j.run_id===r.id),rows,origin);return '<tr><td><b>'+e(r.system.name)+'</b><div class="fineprint">'+e(r.system.kind)+'</div></td><td>'+m.scored+' / '+m.total+'</td><td>'+m.pass+' / '+m.fail+'</td><td><strong>'+pct(m.pass_rate)+'</strong></td><td>'+pct(m.coverage)+'</td></tr>';}).join('')+ui('</tbody></table></div>')+
   (bundle.runs.length>1?ui('<div class="judge-matched"><h3>共同题目比较</h3>')+
    (bundle.runs.length>2?ui('<div class="comparison-selects"><label for="judge-left">比较</label><select id="judge-left">')+bundle.runs.map(r=>'<option value="'+e(r.id)+'" '+(r.id===s.left?'selected':'')+'>'+e(r.system.name)+'</option>').join('')+ui('</select><label for="judge-right">与</label><select id="judge-right">')+bundle.runs.map(r=>'<option value="'+e(r.id)+'" '+(r.id===s.right?'selected':'')+'>'+e(r.system.name)+'</option>').join('')+ui('</select></div>'):'')+
    ui('<p class="comparison-names" dir="auto">')+e(bundle.runs.find(r=>r.id===s.left)?.system.name)+' / '+e(bundle.runs.find(r=>r.id===s.right)?.system.name)+ui('</p><p class="body-copy">')+
    (matched?.matched?e(tr('Shared decided cases: {n}. Left pass rate {left}; right {right}. Both pass: {bothPass}; both fail: {bothFail}.',{n:matched.matched,left:pct(matched.left_rate),right:pct(matched.right_rate),bothPass:matched.both_pass,bothFail:matched.both_fail})):e(tr('选择两个不同系统。仅比较双方都有通过 / 不通过结论的同一道题。')))+
    ui('</p><p class="fineprint">这描述系统在当前样本上的差异。要将差异归因于 RAG，需要控制基础模型、提示词等条件。</p></div>'):'')+ui('</section>');
 }
 function resultsView() {
  const calibration=bundle.dataset.id==='judge-calibration-demo',goldJobs=calibration?available:[],goldScored=goldJobs.map(j=>({j,r:rows.find(r=>r.job_id===j.id&&r.status==='completed')})).filter(x=>x.r),agreement=goldScored.filter(({j,r})=>r.decision.verdict===bundle.cases.find(c=>c.id===j.case_id).judge_expected).length;
  return ui('<div class="results-toolbar"><div><h2>评估结果</h2><p class="fineprint">')+e(tr(RUBRICS[s.rubric].name))+(rows.length?' · '+e(tr(originName[origin])):'')+ui('</p></div><div class="actions">')+button('judge-csv','导出评分 CSV')+ui('</div></div>')+
   (groups.length>1?ui('<div class="result-source field"><label for="judge-group">结果来源 / 裁判模型</label><select id="judge-group" ')+disabled+'>'+groups.map(g=>'<option value="'+e(g.key)+'" '+(g.key===s.group?'selected':'')+'>'+e(g.label)+'</option>').join('')+ui('</select></div>'):'')+
   (rows.length?(origin==='demo_fixture'?ui('<div class="notice amber"><div><strong>这是人工编写的演示结论，没有调用模型。</strong><br>用于熟悉流程，不代表真实 chatbot 或裁判模型的表现。</div></div>'):'')+
    ui('<div class="result-metrics"><div><span>已判定</span><strong>')+summary.scored+'<small> / '+summary.total+ui('</small></strong></div><div><span>通过率</span><strong>')+pct(summary.pass_rate)+ui('</strong></div><div><span>不通过</span><strong>')+summary.fail+ui('</strong></div></div>')+
    ui('<p class="result-status">')+e(tr('无法判断 {cannot} · 评分出错 {error} · 跳过 {skipped} · 待评分 {pending}',{cannot:summary.cannot_judge,error:summary.error,skipped:summary.skipped,pending:summary.pending}))+ui('</p>')+comparison():
    ui('<section class="card results-empty"><span class="empty-symbol" aria-hidden="true">…</span><h2>还没有评分结果</h2><p>数据已经准备好。下一步选择评分标准并运行裁判，或先体验演示样例。</p><div class="actions">')+stepButton('score','去运行评估',true)+button('judge-demo','体验标注样例',false,disabled)+ui('</div></section>'))+
   (calibration?ui('<div class="judge-gold"><b>裁判自检：</b>')+e(tr('Verdicts returned: {returned} / {total}; agreement with human labels: {agree} / {returned}. These four simple checks do not establish judge reliability.',{returned:goldScored.length,total:goldJobs.length,agree:agreement}))+ui('</div>'):'')+
   (rows.length?ui('<section class="card"><div class="card-head"><div><h2>逐条查看评分依据</h2><p>点击“查看”，核对原文、回答与裁判引用。</p></div></div>')+jobsTable()+ui('</section>'):ui('<details class="card advanced-panel" id="pending-jobs"><summary>查看待评分与跳过条目</summary><div class="advanced-content">')+jobsTable()+ui('</div></details>'))+
   (s.detail&&s.jobs.some(j=>j.id===s.detail)?detailView(s.jobs.find(j=>j.id===s.detail)):'')+
   ui('<div class="step-footer">')+stepButton('prepare','准备另一组数据')+stepButton('score','调整标准与评分')+ui('</div>');
 }
 const steps=[['prepare','准备数据','放入问题与两种回答'],['score','运行评估','选择标准并启动裁判'],['results','查看结果','比较表现并核对依据']];
 return ui('<div class="page-heading workspace-heading"><div><h1>Chatbot 评估</h1><p>同一组问题，统一的评分标准，清楚的比较结果。</p></div>')+button('export-json','导出项目')+ui('</div><nav class="workflow" aria-label="评估步骤">')+
  steps.map(([id,title,description],i)=>'<button class="workflow-step '+(s.step===id?'active':'')+'" data-action="judge-step" data-step="'+id+'" '+(s.step===id?'aria-current="step"':'')+'><span class="workflow-number">'+(i+1)+'</span><span><strong>'+e(tr(title))+'</strong><small>'+e(tr(description))+'</small></span></button>').join('')+ui('</nav>')+datasetStrip()+
  (s.busy?ui('<div class="notice neutral live-progress" role="status"><div><strong>正在评分</strong><br>')+e(tr(s.progress||'正在调用真实模型；结果将逐条保存。'))+ui('</div>')+button('judge-stop','本条结束后停止')+ui('</div>'):'')+
  (s.message?ui('<p class="workflow-message" role="status">')+e(tr(s.message))+ui('</p>'):'')+
  '<div class="workflow-content" data-current-step="'+s.step+'">'+(s.step==='prepare'?prepareView():s.step==='score'?scoreView():resultsView())+'</div>';
}
