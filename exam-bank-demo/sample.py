"""A reproducible three-page fixture with original, non-clinical teaching text."""

import pymupdf

SAMPLE_NAME = "Pediatric-visit-communication-sample.pdf"

SAMPLE_PAGES = [
    (
        "Preparing for the visit",
        "Before a pediatric visit, caregivers can write down their main concern and bring a list "
        "of medicines, supplements, allergies, and questions. A short note helps the care team "
        "identify what the family most wants to discuss.",
        "The child can take part in the conversation when appropriate. Invite the child to ask "
        "a question or describe the concern in their own words.",
    ),
    (
        "Sharing a symptom timeline",
        "When describing a symptom, tell the care team when it began, how often it happens, "
        "and how it has changed. Mention what you observed directly and what remains uncertain.",
        "Organize observations in the order they happened. Bring notes if they help you recall "
        "changes rather than trying to remember every detail during the visit.",
    ),
    (
        "Confirming the follow-up plan",
        "Before leaving, repeat the agreed follow-up plan in your own words and ask the care "
        "team to clarify anything unclear. Note whom to contact and how to reach them if "
        "questions come up after the visit.",
        "Keep the written visit summary in a place where the people caring for the child can "
        "find it. Discuss any differences between your notes and the summary with the care team.",
    ),
]


def sample_pdf() -> bytes:
    with pymupdf.open() as document:
        document.set_metadata({
            "title": "Pediatric Visit Communication",
            "subject": "Fictional learning material for the quiz pipeline demo",
        })
        for number, (title, *paragraphs) in enumerate(SAMPLE_PAGES, start=1):
            page = document.new_page(width=595, height=842)
            page.insert_text((56, 110), title, fontsize=23, fontname="hebo")
            for index, paragraph in enumerate(paragraphs):
                y = 148 + index * 103
                page.insert_textbox(pymupdf.Rect(56, y, 539, y + 88), paragraph, fontsize=12)
            page.insert_text((516, 767), str(number), fontsize=9)
        return document.tobytes(no_new_id=True)
