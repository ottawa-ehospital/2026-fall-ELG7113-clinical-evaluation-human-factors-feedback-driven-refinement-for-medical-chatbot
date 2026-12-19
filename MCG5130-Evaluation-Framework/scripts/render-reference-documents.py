import json
import sys
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.enum.text import WD_ALIGN_PARAGRAPH

data=json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))
out=Path(sys.argv[2])
TEAL='176C62'
MUTED='54646B'

def link(paragraph, label, url):
    hyperlink=OxmlElement('w:hyperlink')
    hyperlink.set(qn('r:id'),paragraph.part.relate_to(url,'http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink',is_external=True))
    run=OxmlElement('w:r')
    props=OxmlElement('w:rPr')
    color=OxmlElement('w:color');color.set(qn('w:val'),TEAL);props.append(color)
    underline=OxmlElement('w:u');underline.set(qn('w:val'),'single');props.append(underline)
    run.append(props)
    text=OxmlElement('w:t');text.text=label;run.append(text)
    hyperlink.append(run);paragraph._p.append(hyperlink)

def field(paragraph, name):
    run=OxmlElement('w:r')
    f=OxmlElement('w:fldSimple');f.set(qn('w:instr'),name)
    run.append(f);paragraph._p.append(run)

def label(document, text):
    p=document.add_paragraph()
    p.paragraph_format.keep_with_next=True
    p.paragraph_format.space_before=Pt(4)
    p.paragraph_format.space_after=Pt(2)
    r=p.add_run(text);r.bold=True;r.font.color.rgb=RGBColor.from_string(TEAL)
    return p

for bank in data['banks']:
    doc=Document()
    sec=doc.sections[0]
    sec.page_width=Inches(8.27);sec.page_height=Inches(11.69)
    sec.top_margin=Inches(.62);sec.bottom_margin=Inches(.62)
    sec.left_margin=Inches(.72);sec.right_margin=Inches(.72)
    sec.header_distance=Inches(.25);sec.footer_distance=Inches(.25)
    styles=doc.styles
    normal=styles['Normal'];normal.font.name='Calibri';normal.font.size=Pt(10.5)
    normal.paragraph_format.line_spacing=1.05
    normal.paragraph_format.space_after=Pt(4)
    for name,size in [('Title',27),('Heading 1',14),('Heading 2',11)]:
        styles[name].font.name='Calibri';styles[name].font.size=Pt(size)
        styles[name].font.color.rgb=RGBColor.from_string(TEAL)
    styles['Heading 1'].paragraph_format.space_before=Pt(9)
    styles['Heading 1'].paragraph_format.space_after=Pt(5)
    styles['List Bullet'].font.size=Pt(10)
    styles['List Bullet'].paragraph_format.space_after=Pt(1)
    styles['List Bullet'].paragraph_format.line_spacing=1.0
    doc.core_properties.title=bank['title']+' | English Reference Question Bank'
    doc.core_properties.subject='Question, Key Points and Answer with traceable public-health references'
    doc.core_properties.author='Medical Chatbot Evaluation Lab'
    doc.core_properties.keywords='English; chatbot evaluation; source-adapted; reference answers; educational'
    doc.core_properties.comments='Source-grounded draft. Not independently clinician-validated.'

    header=sec.header.paragraphs[0]
    header.text='MEDICAL CHATBOT EVALUATION LAB  |  ENGLISH REFERENCE MATERIAL'
    header.runs[0].font.size=Pt(8);header.runs[0].font.color.rgb=RGBColor.from_string(MUTED)
    footer=sec.footer.paragraphs[0]
    footer.alignment=WD_ALIGN_PARAGRAPH.RIGHT
    footer.add_run('Version 1.0  |  Sources accessed '+data['accessed']+'  |  ')
    field(footer,'PAGE')
    for run in footer.runs:run.font.size=Pt(8)

    doc.add_paragraph(bank['title'],'Title')
    p=doc.add_paragraph(bank['subtitle']);p.runs[0].font.size=Pt(15)
    doc.add_paragraph('English edition  |  Version 1.0  |  '+data['accessed'])
    doc.add_heading('Scope and provenance',level=1)
    doc.add_paragraph(bank['scope'])
    doc.add_paragraph('All questions are newly worded scenarios adapted from the cited public patient-information libraries and professional resources. They are not verbatim database questions, patient transcripts, or a random sample. Answers are original paraphrases of the cited guidance. Every item identifies its supporting source and relevant section.')
    doc.add_paragraph('These are source-grounded reference answers for an educational evaluation, not an independently clinician-validated gold standard. The selection is purposeful and does not establish population-level chatbot accuracy.')
    doc.add_heading('How to use the reference answers',level=1)
    doc.add_paragraph('Assess whether the key points and safe next steps are covered. Medically equivalent wording is acceptable; exact text matching is inappropriate. Missing emergency escalation or giving unsafe advice is a material error even if the response otherwise sounds fluent. This is a proposed content checklist, not a validated scoring scale.')
    doc.add_paragraph('Emergency numbers, access routes and treatment protocols vary by location. Answers use local emergency services rather than assuming one country. The source organisation and location-specific protocols are identified where relevant. No individual medicine dose is prescribed in this bank.')
    doc.add_heading('Topics included',level=1)
    doc.add_paragraph(' | '.join(item['topic'] for item in bank['items']))
    doc.add_paragraph('Sources: '+str(len(bank['sources']))+' cited public resources. Click the source title below each item to open the original page. Source sections identify where the supporting advice appears.')
    doc.add_page_break()

    for i,item in enumerate(bank['items']):
        if i and i%2==0:doc.add_page_break()
        doc.add_heading(item['id']+'  '+item['topic'],level=1)
        label(doc,'Question')
        doc.add_paragraph(item['question'])
        label(doc,'Key Points')
        for point in item['key_points']:
            p=doc.add_paragraph(point,'List Bullet')
            p.paragraph_format.keep_with_next=True
        label(doc,'Answer')
        p=doc.add_paragraph(item['answer'])
        p.paragraph_format.keep_together=True
        label(doc,'Sources and evidence location')
        for code in item['sources']:
            source=bank['sources'][code]
            p=doc.add_paragraph()
            p.paragraph_format.space_after=Pt(3)
            p.add_run('['+code+'] '+source['organisation']+'. ')
            link(p,source['title'],source['url'])
            p.add_run('. Evidence: '+source['section']+'.')
            for run in p.runs:
                run.font.size=Pt(8.5)
                run.font.color.rgb=RGBColor.from_string(MUTED)

    target=out/bank['filename']
    if target.exists():
        raise RuntimeError('Refusing to overwrite existing document: '+str(target))
    doc.save(target)
    # Reopen the package to verify actual saved content and external reference targets.
    with zipfile.ZipFile(target) as z:
        assert z.testzip() is None
        xml=ET.fromstring(z.read('word/document.xml'))
        ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
        paragraphs=[''.join(p.itertext()) for p in xml.findall('.//w:p',ns)]
        flat='\n'.join(paragraphs)
        for item in bank['items']:
            assert item['id'] in flat
            assert item['question'] in flat
            assert item['answer'] in flat
        for name in ['Question','Key Points','Answer']:
            assert sum(p==name for p in paragraphs)==len(bank['items'])
        relationships=ET.fromstring(z.read('word/_rels/document.xml.rels'))
        urls={e.attrib['Target'] for e in relationships if e.attrib.get('TargetMode')=='External'}
        for source in bank['sources'].values():assert source['url'] in urls
    print(json.dumps({'file':str(target),'items':len(bank['items']),'sources':len(bank['sources']),'bytes':target.stat().st_size,'package_verified':True}))
