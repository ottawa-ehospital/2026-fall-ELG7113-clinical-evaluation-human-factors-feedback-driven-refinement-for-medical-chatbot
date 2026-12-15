from collections import Counter
from html import escape
import logging

import streamlit as st

from chat_requests import LOCAL_QUESTION_TYPES, QUESTION_TYPE_LABELS, parse_quiz_request
from codex_model import find_codex
from generator import ModelSettings, export_quiz, generate_quiz
from ingest import MAX_UPLOAD_MB, parse_pdf, save_source, section_label
from pdf_export import export_quiz_pdf, page_location

st.set_page_config(page_title="Exam Bank Demo", layout="wide")

LOCAL_MODE_LABEL = "ModeA(Local)"
CODEX_MODE_LABEL = "ModeB(API)"
MODEL_API_LABEL = "Quiz-me with model API"

STAGES = (
    ("parse", "Read PDF", "Extract text and page locations"),
    ("index", "Index passages", "Store searchable passages"),
    ("topics", "Identify topics", "Select topics within the requested scope"),
    ("retrieve", "Retrieve evidence", "Find passages for each topic"),
    ("generate", "Draft and check", "Check format, quotes, and duplicates"),
)

st.html("""
<style>
.stMainBlockContainer {max-width: 1040px; padding-top: 2.8rem; padding-bottom: 2rem;}
[data-testid="stHeader"] {background: transparent;}
.quiz-heading {border-bottom:1px solid #d8e1e5; padding:0 0 1.15rem; margin-bottom:.25rem;}
.quiz-heading h1 {margin:0 0 .35rem; padding:0; font-size:clamp(1.8rem,5vw,2.45rem);
  line-height:1.2; color:#16263b; font-weight:760; letter-spacing:-.035em;}
.quiz-heading ul {font-size:.95rem; margin:.6rem 0 0; padding-inline-start:1.3rem;
  color:#536679; line-height:1.5;}
.quiz-heading li + li {margin-top:.22rem;}
.quiz-heading li strong {color:#16263b;}
[data-testid="stVerticalBlockBorderWrapper"] {border-radius:12px;}
.panel-title {font-size:1.05rem; font-weight:760; color:#16263b; margin:0 0 .16rem;}
.source-bar {display:flex; flex-wrap:wrap; align-items:baseline; gap:.35rem .65rem; color:#35495b;
  padding:.62rem .85rem; border-radius:8px; background:#fff; border:1px solid #d8e1e5;
  font-size:.9rem; overflow-wrap:anywhere;}
.source-bar strong {color:#07665d;}
.stage-row {display:grid; grid-template-columns:2rem minmax(0,1fr) auto; align-items:center;
  column-gap:.78rem; padding:.62rem 0; border-bottom:1px solid #e4e9ee;}
.stage-row:last-child {border-bottom:0;}
.stage-icon {width:1.7rem; height:1.7rem; display:grid; place-items:center; font-size:.73rem;
  font-variant-numeric:tabular-nums; font-weight:700; border-radius:7px; background:#edf1f4; color:#4e6175;}
.stage-icon.done {background:#e0f2ed; color:#047063;}
.stage-icon.active {background:#dcebf9; color:#165c90;}
.stage-title {font-size:.91rem; font-weight:740; color:#182a3f;}
.stage-detail {color:#596b7e; font-size:.78rem; overflow-wrap:anywhere;}
.stage-tag {font-size:.69rem; color:#566879; background:#edf1f4; border-radius:999px;
  text-align:center; padding:.22rem .52rem; white-space:nowrap;}
.stage-tag.done {background:#e0f2ed; color:#006356;}
.stage-tag.active {background:#dcebf9; color:#174f79;}
.citation {color:#135f58; background:#eaf5f0; border:1px solid #d5e9e2;
  border-radius:12px; padding:1rem; overflow-wrap:anywhere;}
.citation p {margin:.45rem 0 0; color:#203c40; line-height:1.62; white-space:pre-wrap;}
.citation small {color:#35655e;}
[data-testid="stText"] {white-space:pre-wrap; overflow-wrap:anywhere;}
@media(max-width:650px) {.stage-row {column-gap:.45rem;}}
</style>
<div class="quiz-heading">
  <h1>Exam Bank Demo</h1>
  <ul>
    <li><strong>Upload a PDF.</strong> Enter a topic or section and the number of questions.</li>
    <li><strong>Retrieve evidence.</strong> The app indexes the PDF and finds relevant passages.</li>
    <li><strong>Generate and check.</strong> Get draft questions, reference answers, and page citations. The app checks quotes and duplicates.</li>
    <li><strong>Review and export.</strong> Compare each draft with its source and download the question set as JSON or PDF.</li>
  </ul>
</div>
""")


def stages_html(completed: dict, active: str = "", active_detail: str = "") -> str:
    rows = []
    for key, title, description in STAGES:
        state = "done" if key in completed else ("active" if key == active else "")
        status = {"done": "Complete", "active": "Running", "": "Pending"}[state]
        detail = (active_detail if state == "active" and active_detail else
                  completed.get(key, description))
        rows.append(
            f'<div class="stage-row"><div class="stage-icon {state}" aria-hidden="true">{"✓" if state == "done" else "·"}</div>'
            f'<div><div class="stage-title">{title}</div>'
            f'<div class="stage-detail">{escape(detail)}</div></div>'
            f'<span class="stage-tag {state}">{status}</span></div>'
        )
    return "".join(rows)


def line(label: str, text: str) -> None:
    st.html(f"<strong>{escape(label)}</strong>")
    st.text(text)


def render_run(run, turn_number: int) -> None:
    quiz_me = getattr(run, "generator", None) == "quiz-me"
    codex_run = quiz_me and run.model == "Codex CLI"
    mode = MODEL_API_LABEL if quiz_me else {"model_rag": "Model-generated"}.get(run.mode, LOCAL_MODE_LABEL)
    if codex_run:
        mode = CODEX_MODE_LABEL
    st.caption(f"{run.source_file} · {mode}")
    requested_counts = getattr(run, "requested_question_counts", {})
    if requested_counts:
        generated_counts = Counter(item.draft.question_type for item in run.candidates)
        st.caption(" · ".join(
            f"{QUESTION_TYPE_LABELS[kind]} {generated_counts[kind]}/{requested}"
            for kind, requested in requested_counts.items()
        ))
        if run.mode == "local_template":
            skipped_types = [QUESTION_TYPE_LABELS[kind].lower() for kind in requested_counts if kind not in LOCAL_QUESTION_TYPES]
            if skipped_types:
                st.info(f"{LOCAL_MODE_LABEL} supports short answers and scenario case studies. Skipped the requested {' and '.join(skipped_types)} questions.")
    if not run.candidates:
        st.info("No question drafts passed the checks. Try a section with more explanatory text.")
    else:
        picker = st.selectbox if len(run.candidates) > 8 else st.radio
        picker_options = {} if len(run.candidates) > 8 else {"horizontal": True}
        pick = picker(
            "Select a question", range(len(run.candidates)), format_func=lambda index: f"Question {index + 1}",
            label_visibility="collapsed", key=f"question_{turn_number}", **picker_options,
        )
        if pick >= len(run.candidates):
            pick = 0
        candidate = run.candidates[pick]
        draft = candidate.draft
        options = getattr(draft, "options", None)
        scoring_criteria = getattr(draft, "scoring_criteria", None)
        scenario = getattr(draft, "scenario", None)
        question_type = getattr(draft, "question_type", "short_answer")
        question_panel, evidence_panel = st.columns([1, 1], gap="medium")
        with question_panel:
            with st.container(border=True):
                st.html('<div class="panel-title">Question draft</div>')
                if quiz_me or scenario:
                    type_label = QUESTION_TYPE_LABELS.get(question_type, "Fill in the blank")
                    st.caption(f"{type_label} · {candidate.topic.title}")
                else:
                    st.caption(f"Topic: {candidate.topic.title}")
                if scenario:
                    line("Scenario", scenario)
                line("Question", draft.stem)
                if options:
                    line("Options", "\n".join(f"{letter}. {option}" for letter, option in zip("ABCD", options, strict=True)))
                line("Reference answer", draft.answer)
                if scoring_criteria:
                    with st.expander("Scoring criteria"):
                        st.text(scoring_criteria)
                if draft.explanation != draft.answer:
                    with st.expander("Explanation"):
                        st.text(draft.explanation)
        with evidence_panel:
            with st.container(border=True):
                st.html('<div class="panel-title">Source evidence</div>')
                caption = escape(f"{run.source_file} · {page_location(candidate.cited)} · {candidate.cited.section}")
                st.html(f'<div class="citation"><small>{caption}</small>'
                        f'<p>{escape(candidate.draft.evidence_quote)}</p></div>')
                if codex_run:
                    st.caption("Generated and reviewed with quiz-me and Codex. Quote verified against the PDF.")
                elif quiz_me:
                    st.caption("Passed quiz-me model review. Passage matched to the PDF. Review before use.")
                else:
                    st.caption("Quote verified against the PDF. Review the answer before use.")
                with st.expander(f"Retrieved passages ({len(candidate.retrieved)})"):
                    line("Search query", candidate.topic.query)
                    for hit in candidate.retrieved:
                        label = f"{hit.id} · {page_location(hit)} · {hit.section}"
                        if hit.id == candidate.cited.id:
                            label += " · Cited"
                        line(label, hit.text)
        json_download, pdf_download = st.columns(2)
        json_download.download_button(
            "Download question drafts (JSON)", export_quiz(run), file_name="question-drafts.json", mime="application/json",
            key=f"download_{turn_number}", on_click="ignore",
        )
        pdf_download.download_button(
            "Download question drafts (PDF)", export_quiz_pdf(run), file_name="question-drafts.pdf", mime="application/pdf",
            key=f"download_pdf_{turn_number}", on_click="ignore",
        )
    with st.expander("Search details"):
        line(f"Sections in scope ({len(run.scope_sections)})", ", ".join(run.scope_sections))
        if run.skipped_pages:
            line(f"Pages with insufficient extractable text ({len(run.skipped_pages)})",
                 ", ".join(map(str, run.skipped_pages)))
        if run.skipped_topics:
            line(f"Skipped topics ({len(run.skipped_topics)})", "\n".join(run.skipped_topics))


def render_message(message: dict, turn_number: int) -> None:
    with st.chat_message(message["role"]):
        if message.get("text"):
            st.text(message["text"])
        if message.get("attachment"):
            st.caption("PDF · " + message["attachment"])
        if message.get("steps"):
            with st.expander("Generation steps"):
                st.html(stages_html(message["steps"]))
        if message.get("run") is not None:
            render_run(message["run"], turn_number)


def render_current_source(slot, source) -> None:
    label = f"{source.filename} · {source.page_count} {'page' if source.page_count == 1 else 'pages'}" if source else "No PDF attached"
    slot.html(f'<div class="source-bar"><strong>Source document</strong><span>{escape(label)}</span></div>')


state = st.session_state
state.setdefault("quiz_chat_messages", [])
state.setdefault("quiz_chat_source", None)
settings = ModelSettings.from_env()
codex_executable = find_codex()
modes = [LOCAL_MODE_LABEL]
if codex_executable:
    modes.append(CODEX_MODE_LABEL)
if settings:
    modes.append(MODEL_API_LABEL)
mode = st.selectbox(
    "Generation mode", modes,
    help="Quiz-me sends retrieved PDF passages to the selected model. Codex uses your existing login and usage allowance.",
) if len(modes) > 1 else modes[0]
use_model = mode != LOCAL_MODE_LABEL
if mode == CODEX_MODE_LABEL:
    st.caption("Quiz-me uses Codex to generate and review short answers, multiple-choice questions, and scenario case studies.")

if state.quiz_chat_source:
    source_col, action_col = st.columns([2, 1], gap="small")
    render_current_source(source_col, state.quiz_chat_source)
    whole_document = action_col.button("Generate from full document", width="stretch")
else:
    render_current_source(st, None)
    whole_document = False

if not state.quiz_chat_messages:
    with st.chat_message("assistant"):
        if use_model:
            st.markdown("Use **+** to attach a PDF. Enter a topic, optional section or pages, and the count for each question type.")
        else:
            st.markdown("Use **+** to attach a PDF. Enter a topic, optional section or pages, and the number of short answers or scenario case studies.")
        st.caption(f"Text-based PDFs up to {MAX_UPLOAD_MB} MB.")
for index, previous in enumerate(state.quiz_chat_messages):
    render_message(previous, index)

submission = st.chat_input(
    "Attach a PDF or enter your question request",
    accept_file=True, file_type="pdf", max_chars=600, key="quiz_chat_input",
)
attachment = None
instruction = ""
if submission is not None:
    instruction = submission.text.strip()
    if submission.files:
        uploaded = submission.files[0]
        attachment = (uploaded.name, uploaded.getvalue())
elif whole_document:
    instruction = "Generate questions from the entire document"

if instruction or attachment:
    history = state.quiz_chat_messages
    user_message = {"role": "user", "text": instruction, "attachment": attachment[0] if attachment else ""}
    history.append(user_message)
    render_message(user_message, len(history) - 1)
    reply = {"role": "assistant"}
    if attachment:
        try:
            with st.spinner("Reading PDF…"):
                source = parse_pdf(*attachment)
                save_source(source, attachment[1])
            state.quiz_chat_source = source
        except (ValueError, OSError) as error:
            reply["text"] = str(error) if isinstance(error, ValueError) else "The PDF could not be saved. Check access to the data folder."
            if state.quiz_chat_source:
                reply["text"] += " The current document is still " + state.quiz_chat_source.filename + "."

    source = state.quiz_chat_source
    if "text" not in reply:
        if not source:
            reply["text"] = f"Attach a PDF using + in the message box. The file limit is {MAX_UPLOAD_MB} MB."
        elif not instruction:
            sections = list(dict.fromkeys(section_label(chunk.section) for chunk in source.chunks))
            example = (
                "Generate 2 short answers, 3 multiple choices, and 1 scenario case study from pages 2–8."
                if use_model else "Generate 3 short answers and 2 scenario case studies from pages 2–8."
            )
            reply["text"] = (
                f"Loaded {source.filename} ({source.page_count} {'page' if source.page_count == 1 else 'pages'})."
                f"\nDetected sections: {', '.join(sections[:8])}{', …' if len(sections) > 8 else '.'}"
                f"\nFor example: {example}"
            )
        else:
            try:
                request = parse_quiz_request(instruction)
                steps = {"parse": f"PDF loaded · {source.page_count} {'page' if source.page_count == 1 else 'pages'}"}
                with st.chat_message("assistant"):
                    with st.status("Finding evidence and drafting questions…", expanded=True) as status:
                        flow = st.empty()
                        flow.html(stages_html(steps, "index"))

                        def progress(stage: str, summary: str) -> None:
                            if stage == "indexing":
                                flow.html(stages_html(steps, "index", summary))
                                return
                            if stage == "generating":
                                flow.html(stages_html(steps, "generate", summary))
                                return
                            steps[stage] = summary
                            remaining = next((key for key, _, _ in STAGES if key not in steps), "")
                            flow.html(stages_html(steps, remaining))

                        result = generate_quiz(
                            source, settings if mode == MODEL_API_LABEL else None, progress, request,
                            codex_executable=codex_executable if mode == CODEX_MODE_LABEL else None,
                        )
                        status.update(label="Generation complete", state="complete", expanded=False)
                count = len(result.candidates)
                note = f"Generated {count} question {'draft' if count == 1 else 'drafts'} from the current PDF."
                target_count = result.requested_count
                if not use_model and request.question_counts:
                    target_count = sum(request.question_counts.get(kind, 0) for kind in LOCAL_QUESTION_TYPES)
                if count < target_count:
                    checks = "model review and citation checks" if result.generator else "format, citation, and duplicate checks"
                    note = f"Requested {target_count} questions in this mode. {count} passed the {checks}."
                reply.update(text=note, run=result, steps=steps)
            except ValueError as error:
                reply["text"] = str(error)
            except Exception:
                logging.getLogger(__name__).exception("Quiz pipeline failed")
                reply["text"] = "Generation stopped. Check access to the data folder and search index, then retry."
    history.append(reply)
    st.rerun()
