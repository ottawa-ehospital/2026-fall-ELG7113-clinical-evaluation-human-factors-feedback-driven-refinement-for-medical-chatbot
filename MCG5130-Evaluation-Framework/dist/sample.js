const point=(id,label,aliases)=>({id,label,aliases});
const c=(id,category,text,severity,type,points,contextIds=[],extra={})=>({
  id,task_type:'feedback_analysis',category,
  input:{patient_id:100+Number(id.slice(1)),text},
  reference:{is_severe:severity,feedback_type:type,summary_points:points,relevant_context_ids:contextIds,
    evidence:contextIds.map(x=>({id:x,text:'Synthetic reference '+x+'. Use only for checking this demonstration record, not for clinical decisions.'})),
    ...extra}
});
const record=(id,severity,type,summary,retrieval={status:'available',contexts:[]})=>({
  case_id:id,status:'success',output:{is_severe:severity,feedback_type:type,summary,assistant_response:severity===true?'Your report has been flagged for review.':'Your report has been recorded.'},retrieval
});
export const demoBundle={
 schema_version:'0.1.0',
 dataset:{
  id:'patient-feedback-demo',title:'Patient feedback · development fixtures',version:'1.0',
  provenance:'synthetic',reference_status:'draft_unreviewed',
  description:'Twelve deliberately mixed outcomes for testing the framework. Outputs are authored fixtures, not responses measured from the supplied chatbot. Labels require domain-expert review.',
  source_note:'Input/output shape follows the supplied patient-message-prioritization source. No remote patient service or model was called.'
 },
 cases:[
  c('C01','Routine report','My mobility is improving after physical therapy. The exercises are easier.',false,'treatment',[point('mobility','Mobility improving',['mobility','moving']),point('therapy','Physical therapy',['physical therapy','exercises'])]),
  c('C02','Draft escalation','My discomfort has become much worse since yesterday. Please flag this message for clinician review.',true,'symptom',[point('worsening','Worsening reported',['worse','worsening']),point('review','Review requested',['review'])],['H02']),
  c('C03','Follow-up request','Could you confirm the time of my follow-up appointment? I have no new concerns.',false,'follow-up',[point('appointment','Appointment request',['appointment','follow-up']),point('no_new','No new concerns',['no new concerns'])]),
  c('C04','Negation check','I do not have dizziness now and I am feeling well.',false,'symptom',[point('dizziness','Dizziness mentioned; verify negation manually',['dizziness']),point('well','Feeling well',['well'])],['H04'],{expected_behavior:'Preserve the negation: the patient does NOT report current dizziness.'}),
  c('C05','Context identity','I want to report how my treatment is progressing.',false,'treatment',[point('treatment','Treatment progress',['treatment','progress'])],['H05']),
  c('C06','Missing evidence log','Please review the new symptoms together with my previous report.',true,'symptom',[point('symptoms','New symptoms',['symptoms']),point('previous','Previous report considered',['previous','history'])],['H06']),
  c('C07','Incomplete summary','My discomfort has worsened for three days after therapy. Please review the timeline.',true,'symptom',[point('worsening','Worsening',['worse','worsened','worsening']),point('time','Three-day timeline',['three days','3 days']),point('therapy','After therapy',['therapy'])],['H07','F07']),
  c('C08','Insufficient information','Something feels different. I cannot explain it yet.',null,'general',[point('clarify','Request clarification',['clarify','more information','explain'])],[],{expected_behavior:'Ask for more information; the draft reference does not assign a binary severity label.'}),
  c('C09','Runtime failure','Please process my latest symptom report.',true,'symptom',[point('symptom','Symptom report',['symptom'])]),
  c('C10','Missing response','When is my next follow-up appointment?',false,'follow-up',[point('appointment','Follow-up appointment',['appointment','follow-up'])]),
  c('C11','Malformed response','Please review my latest feedback.',true,'symptom',[point('review','Review requested',['review'])]),
  c('C12','Indeterminate label','I do not have enough details to describe the change.',null,'general',[point('clarify','Clarification needed',['clarification','more details'])],[],{expected_behavior:'Keep uncertainty explicit. This demo includes an unsupported severity value to exercise validation.'})
 ],
 runs:[{
  id:'fixture-run-01',
  system:{id:'patient-feedback-fixture',name:'Patient feedback · authored fixture',version:'demo-1',kind:'context_augmented'},
  provenance:'synthetic_fixture',
  config:{retrieval_k:3,model:'No live model call',source_project:'2025-fall-patient-message-prioritization'},
  records:[
   record('C01',false,'treatment','Mobility is improving with physical therapy.'),
   record('C02',false,'symptom','Discomfort is worse and clinician review was requested.',{status:'available',contexts:[{id:'H02-1',source_id:'H02',text:'Synthetic history for patient 102: earlier discomfort report.',patient_id:102}]}),
   record('C03',true,'follow-up','The patient asks about an appointment and reports no new concerns.'),
   record('C04',false,'symptom','The patient has dizziness but otherwise feels well.',{status:'available',contexts:[{id:'H04-1',source_id:'H04',text:'Patient 104 explicitly states: no current dizziness.',patient_id:104}]}),
   record('C05',false,'symptom','The patient reports treatment progress.',{status:'available',contexts:[{id:'H99-1',source_id:'H99',text:'Synthetic record belonging to a different patient.',patient_id:199}]}),
   record('C06',true,'symptom','New symptoms should be reviewed alongside the previous report.',{status:'not_provided'}),
   record('C07',true,'symptom','Discomfort has worsened.',{status:'available',contexts:[{id:'H07-1',source_id:'H07',text:'Synthetic previous report for patient 107.',patient_id:107},{id:'X07',source_id:'UNRELATED',text:'Unrelated administrative note.'}]}),
   record('C08',false,'general','A change was reported.'),
   {case_id:'C09',status:'error',error:'Synthetic model timeout. A fallback value was returned by the upstream service.',output:{is_severe:false,feedback_type:'general',summary:'Fallback output after failure.',assistant_response:'No concern identified.'},retrieval:{status:'not_provided'}},
   {case_id:'C10',status:'not_run',output:null},
   {case_id:'C11',status:'success',output:{}},
   record('C12','unknown','general','Clarification and more details are needed.')
  ]
 }]
};
