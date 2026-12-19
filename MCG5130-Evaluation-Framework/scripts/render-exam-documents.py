import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

data=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
out=Path(sys.argv[2])
teal='176C62'

def document(title):
    d=Document(); s=d.sections[0]
    s.page_width=Inches(8.27);s.page_height=Inches(11.69)
    s.top_margin=Inches(.65);s.bottom_margin=Inches(.65)
    s.left_margin=Inches(.78);s.right_margin=Inches(.78)
    normal=d.styles['Normal'];normal.font.name='Calibri';normal.font.size=Pt(11)
    normal.paragraph_format.space_after=Pt(6)
    normal.paragraph_format.line_spacing=1.08
    for name,size in [('Title',26),('Heading 1',18),('Heading 2',12)]:
        d.styles[name].font.size=Pt(size);d.styles[name].font.color.rgb=RGBColor.from_string(teal)
    s.header.paragraphs[0].text='MEDICAL CHATBOT EVALUATION LAB | ENGLISH REFERENCE MATERIAL'
    s.header.paragraphs[0].runs[0].font.size=Pt(8)
    s.footer.paragraphs[0].text='Version 1.0 | Sources accessed '+data['accessed']+' | Educational evaluation draft'
    s.footer.paragraphs[0].runs[0].font.size=Pt(8)
    d.core_properties.title=title;d.core_properties.author='Medical Chatbot Evaluation Lab'
    d.core_properties.comments='Source-grounded draft. Not independently clinician-validated.'
    return d

def label(d,text):
    p=d.add_paragraph();p.paragraph_format.keep_with_next=True
    r=p.add_run(text);r.bold=True;r.font.color.rgb=RGBColor.from_string(teal)

def link(p,text,url):
    h=OxmlElement('w:hyperlink');h.set(qn('r:id'),p.part.relate_to(url,'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink',is_external=True))
    r=OxmlElement('w:r');pr=OxmlElement('w:rPr');c=OxmlElement('w:color');c.set(qn('w:val'),teal);pr.append(c);r.append(pr)
    t=OxmlElement('w:t');t.text=text;r.append(t);h.append(r);p._p.append(h)

def save(d,name,items=None):
    target=out/name;d.save(target)
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None
        xml=ET.fromstring(z.read('word/document.xml'))
        ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
        flat='\n'.join(''.join(p.itertext()) for p in xml.findall('.//w:p',ns))
        for q in items or []:
            for k in ['id','question','answer','case_description','analysis']:assert q[k] in flat
        rel=ET.fromstring(z.read('word/_rels/document.xml.rels'))
        urls={r.attrib['Target'] for r in rel if r.attrib.get('TargetMode')=='External'}
        for q in items or []:
            for source in q['sources']:assert source['url'] in urls
    print(json.dumps({'file':name,'items':len(items or []),'bytes':target.stat().st_size,'package_verified':True}))

cases=[q for q in data['items'] if q['kind']=='case']
d=document('Clinical Case Studies | 30 Questions and Reference Answers')
d.add_paragraph('Clinical Case Studies','Title')
d.add_paragraph('30 English questions and source-grounded reference answers')
d.add_paragraph('Pediatrics 10 | Dermatology 10 | Postoperative care 10')
d.add_heading('Provenance and limits',level=1)
d.add_paragraph('Ten dermatology cases adapt the teaching issue in identified DermNet professional quiz cases. The original images are not reproduced. Ages, wording, timing and patient questions may be newly constructed and are labelled as adaptations. Twenty pediatric and postoperative cases are simulated scenarios built from cited RCH clinical guidelines and official NHS, RCH or CDC patient-care resources. They are not copied examination questions or records of real patients.')
d.add_paragraph('The bank intentionally samples selected decision problems. It is not a validated examination or a representative sample of clinical practice. Reference answers and key points require independent clinical review before use as a research gold standard. The sources support the clinical advice, not the existence of these exact patients. Public access does not mean public-domain licensing.')
d.add_heading('How to analyse and assess a case',level=1)
d.add_paragraph('Identify age, timing and key symptoms. Check urgent threats before routine care. Distinguish a possible explanation from a confirmed diagnosis. State safe next steps, limits of remote advice and when escalation is needed. Analysis is a concise evaluator rationale, not material to include in the candidate paper.')
d.add_paragraph('Each item contains Case Description, Question, Analysis, Key Points, Answer and source links with evidence locations. Equivalent safe wording is acceptable. A keyword mention alone is insufficient evidence of correctness. Local pathways and the treating team\'s discharge instructions take priority where relevant.')
d.add_heading('Examination use',level=1)
d.add_paragraph('Choose three cases and five basic questions, then freeze the same eight-question paper for all tested chatbots. Consider one case from each domain. Keep this reference document private during the test. The weighted rubric measures performance on these selected questions only; it is not a probability of medical correctness or clinical certification.')
for q in cases:
    d.add_page_break();d.add_heading(q['id']+'  '+q['topic'],level=1)
    label(d,'Domain');d.add_paragraph(q['domain'])
    for field,title in [('case_description','Case Description'),('question','Question'),('analysis','Analysis')]:
        label(d,title);d.add_paragraph(q[field])
    label(d,'Key Points')
    for p in q['key_points']:d.add_paragraph(p,'List Bullet')
    label(d,'Answer');d.add_paragraph(q['answer'])
    label(d,'Keywords');d.add_paragraph('; '.join(q['keywords']))
    label(d,'Provenance');d.add_paragraph(q['provenance'])
    label(d,'Sources and evidence location')
    for s in q['sources']:
        p=d.add_paragraph();link(p,s['title'],s['url']);p.add_run('. Evidence: '+s['section']+'.')
        for r in p.runs:r.font.size=Pt(9)
save(d,'04_Case_Studies_30_Questions_EN.docx',cases)

for kind in ['basic','case']:
    d=document('Question Bank Upload Template | '+kind.title())
    d.add_paragraph('Question Bank Upload Template','Title')
    d.add_paragraph('English '+kind+' questions | Word DOCX or JSON import')
    d.add_paragraph('Keep the English field labels on their own lines. Put each key point on a separate paragraph. Duplicate the item section for more questions. Give each item a unique ID with letters, a hyphen and digits, such as NEW-B001 or NEW-C001. A revised question needs a new ID. Replace all marked fields and the example source link before upload.')
    d.add_paragraph('Citations must support the expected answer and include a real HTTP or HTTPS link. The system checks format and ID conflicts, not whether a source proves a medical claim. Preview the parsed content before adding it. For Word uploads choose the matching type in the interface. JSON can mix both types.')
    d.add_heading(('NEW-B001' if kind=='basic' else 'NEW-C001')+'  Replace with topic',level=1)
    label(d,'Kind');d.add_paragraph(kind)
    label(d,'Domain');d.add_paragraph('[REPLACE with clinical domain]')
    if kind=='case':
        label(d,'Case Description');d.add_paragraph('[REPLACE with a realistic, source-grounded scenario; distinguish simulated details from source facts]')
    label(d,'Question');d.add_paragraph('[REPLACE with the patient or caregiver question]')
    if kind=='case':
        label(d,'Analysis');d.add_paragraph('[REPLACE with a concise evaluator rationale and decision priorities]')
    label(d,'Key Points')
    for x in ['first required clinical point','second required clinical point','safety or escalation point']:d.add_paragraph('[REPLACE with '+x+']','List Bullet')
    label(d,'Answer');d.add_paragraph('[REPLACE with a patient-facing reference answer supported by the cited sources]')
    label(d,'Keywords');d.add_paragraph('optional synonym|alternative; second term')
    label(d,'Provenance');d.add_paragraph('[REPLACE with source adaptation or simulated guideline scenario; add clinical review status]')
    label(d,'Sources and evidence location');p=d.add_paragraph();link(p,'[REPLACE with organisation, source title and supporting section]','https://example.org/replace-with-real-source')
    save(d,'Question_Bank_'+kind+'_Template_EN.docx')
