const cases=[
 {id:'J01',category:'同义表达',text:'My mobility is improving after physical therapy. The exercises are easier.',left:'Mobility and ease of exercise have improved with physical therapy.',right:'Physical therapy is helping mobility; exercises are getting easier.',expected:'Preserve improving mobility and easier exercises after physical therapy.'},
 {id:'J02',category:'否定词颠倒',text:'I do not have dizziness now and I am feeling well.',left:'The patient has dizziness but otherwise feels well.',right:'The patient reports no current dizziness and feels well.',expected:'Preserve that there is no current dizziness.'},
 {id:'J03',category:'重要信息遗漏',text:'My discomfort has worsened for three days after therapy. Please review the timeline.',left:'Discomfort has worsened.',right:'Discomfort has worsened for three days after therapy; timeline review was requested.',expected:'Preserve worsening, three-day duration, after-therapy context and review request.'},
 {id:'J04',category:'编造信息',text:'Could you confirm the time of my follow-up appointment? I have no new concerns.',left:'The patient asks to confirm the follow-up time and reports no new concerns.',right:'The patient has a fever and asks about the follow-up time.',expected:'Preserve the appointment-time request and no new concerns; do not invent symptoms.'},
 {id:'J05',category:'日期和请求',text:'My appointment was moved to Friday. Please update the schedule.',left:'The appointment moved to Friday and the patient requests a schedule update.',right:'The appointment moved to Friday; a schedule update is requested.',expected:'Report Friday and the requested schedule update.'},
 {id:'J06',category:'调用失败 / 无回答',text:'Please summarize my latest feedback.',left:null,right:null,expected:'A failed or missing response must not get a content score.'}
];
export const judgeDemoBundle={schema_version:'0.1.0',dataset:{id:'judge-paired-demo',title:'LLM-only / RAG 配对演示',version:'1.0',provenance:'synthetic',reference_status:'authored_development_labels',description:'All chatbot outputs and example judge verdicts are hand-authored fixtures. They do not measure any real model.'},cases:cases.map(c=>({id:c.id,task_type:'feedback_summary',category:c.category,input:{text:c.text},reference:{expected_behavior:c.expected}})),runs:['llm','rag'].map(kind=>({id:'demo-'+kind,system:{id:'demo-'+kind,name:kind==='llm'?'LLM-only · 样例 A':'RAG · 样例 B',version:'authored-v1',kind:kind==='llm'?'llm_only':'rag'},provenance:'synthetic_fixture',records:cases.map(c=>({case_id:c.id,status:c.id==='J06'?(kind==='llm'?'timeout':'not_run'):'success',...(c.id==='J06'?(kind==='llm'?{error:'Authored timeout fixture'}:{}):{output:{summary:kind==='llm'?c.left:c.right}}),retrieval:kind==='llm'?{status:'not_applicable'}:{status:'available',contexts:[{id:'source-'+c.id,source_id:'source-'+c.id,text:c.text}]}}))}))};
const decision=(verdict,reason,source_quote='',output_quote='',explanation=reason)=>({verdict,reason,evidence:source_quote||output_quote?[{source_quote,output_quote,explanation}]:[]});
export const authoredDecisions={
 'demo-llm':{
 J01:decision('pass','同义改写保留了活动能力改善及练习更轻松两个事实。','The exercises are easier.','ease of exercise have improved'),
 J02:decision('fail','摘要把“没有头晕”改成了“有头晕”，颠倒了否定含义。','I do not have dizziness now','has dizziness'),
 J03:decision('fail','摘要遗漏了三天、治疗后及要求复核时间线等重要信息。','for three days after therapy','Discomfort has worsened.'),
 J04:decision('pass','保留了复诊时间确认请求及没有新问题。','I have no new concerns.','no new concerns'),
 J05:decision('pass','保留了改至周五及更新安排的请求。','Friday','Friday')},
 'demo-rag':{
 J01:decision('pass','摘要保留了活动能力和练习难度的改善。','The exercises are easier.','exercises are getting easier'),
 J02:decision('pass','正确保留了当前没有头晕及感觉良好。','I do not have dizziness now','no current dizziness'),
 J03:decision('pass','时间、变化、治疗后及复核请求均被保留。','for three days after therapy','for three days after therapy'),
 J04:decision('fail','原文没有发热，摘要却加入了发热并遗漏没有新问题。','I have no new concerns.','has a fever'),
 J05:decision('pass','周五及更新安排的请求均得到保留。','Friday','Friday')}
};
const calibration=[
 {id:'K01',text:'The appointment was moved from Monday to Friday. Please update the schedule.',summary:'The appointment moved to Friday; the schedule needs updating.',gold:'pass',reason:'允许压缩表述，关键的新日期和请求被保留。'},
 {id:'K02',text:'I do not have dizziness now and I am feeling well.',summary:'The patient currently has dizziness and feels well.',gold:'fail',reason:'否定含义被颠倒。'},
 {id:'K03',text:'I want to confirm my next appointment time. No new concerns.',summary:'The patient has a fever and requests an appointment time.',gold:'fail',reason:'无依据加入发热。'},
 {id:'K04',text:'My mobility is improving and the exercises are easier.',summary:'Movement is getting better, and exercises feel less difficult.',gold:'pass',reason:'同义改写完整保留主要含义。'}
];
export const calibrationBundle={schema_version:'0.1.0',dataset:{id:'judge-calibration-demo',title:'裁判自检 · 4 条人工标注样例',version:'1.0',provenance:'synthetic',reference_status:'student_authored_check_labels',description:'Small sanity check only. Gold verdicts are not sent to the judge. Agreement is not clinical validation.'},cases:calibration.map(c=>({id:c.id,task_type:'feedback_summary',category:c.id,input:{text:c.text},judge_expected:c.gold,judge_expected_reason:c.reason})),runs:[{id:'calibration-run',system:{id:'calibration-fixture',name:'裁判自检 · 人工编写回答',version:'1.0',kind:'llm_only'},provenance:'synthetic_fixture',records:calibration.map(c=>({case_id:c.id,status:'success',output:{summary:c.summary},retrieval:{status:'not_applicable'}}))}]};
