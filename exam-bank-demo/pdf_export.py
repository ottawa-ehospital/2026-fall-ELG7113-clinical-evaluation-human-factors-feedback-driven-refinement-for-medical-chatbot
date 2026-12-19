from __future__ import annotations

from html import escape
from io import BytesIO
from typing import TYPE_CHECKING

import pymupdf

from chat_requests import QUESTION_TYPE_LABELS

if TYPE_CHECKING:
    from generator import Evidence, QuizRun


PDF_CSS = """
body { font-family: sans-serif; font-size: 11pt; line-height: 1.45; color: #182a3f; }
h1 { font-size: 24pt; margin: 0 0 4pt; }
h2 { font-size: 17pt; margin: 16pt 0 8pt; }
h3 { font-size: 12pt; margin: 13pt 0 3pt; page-break-after: avoid; }
p { margin: 3pt 0 6pt; }
.meta { color: #536679; font-size: 10pt; }
.source { color: #135f58; font-size: 10pt; }
.answer-key { page-break-before: always; margin-top: 0; }
"""

PAPER = pymupdf.paper_rect("letter")
CONTENT = PAPER + (54, 48, -54, -48)


def page_location(evidence: Evidence) -> str:
    position = f"File page {evidence.page}"
    label = getattr(evidence, "page_label", None)
    if label and label != str(evidence.page):
        position += f" · PDF page label {label}"
    return position


def paragraph(text: str, *, label: str = "", style: str = "") -> str:
    prefix = f"<strong>{label}</strong><br>" if label else ""
    content = "<br>".join(escape(line) for line in text.splitlines())
    return f'<p class="{style}">{prefix}{content}</p>'


def export_quiz_pdf(run: QuizRun) -> bytes:
    questions = [
        "<h1>Exam Bank Demo</h1>",
        paragraph(
            f"{run.source_file} · {len(run.candidates)} of {run.requested_count} requested · Draft",
            style="meta",
        ),
        "<h2>Questions</h2>",
    ]
    answers = ['<h2 class="answer-key">Answer key and source evidence</h2>']
    for number, candidate in enumerate(run.candidates, start=1):
        draft = candidate.draft
        type_label = QUESTION_TYPE_LABELS.get(draft.question_type, "Fill in the blank")
        questions.append(f"<h3>{number}. {escape(type_label)}</h3>")
        if draft.scenario:
            questions.append(paragraph(draft.scenario, label="Scenario"))
        questions.append(paragraph(draft.stem))
        if draft.options:
            option_lines = [f"{letter}. {option}" for letter, option in zip("ABCD", draft.options)]
            questions.append(paragraph("\n".join(option_lines)))

        answers.append(f"<h3>Question {number}</h3>")
        answers.append(paragraph(draft.answer, label="Reference answer"))
        if draft.explanation != draft.answer:
            answers.append(paragraph(draft.explanation, label="Explanation"))
        if draft.scoring_criteria:
            answers.append(paragraph(draft.scoring_criteria, label="Scoring criteria"))
        source = f"{run.source_file} · {page_location(candidate.cited)} · {candidate.cited.section}"
        answers.append(paragraph(source, label="Source", style="source"))
        answers.append(paragraph(draft.evidence_quote))

    story = pymupdf.Story("".join(questions + answers), user_css=PDF_CSS)
    with BytesIO() as buffer:
        writer = pymupdf.DocumentWriter(buffer)
        story.write(writer, lambda *_: (PAPER, CONTENT, None))
        writer.close()
        return buffer.getvalue()
