# Exam Bank Demo

Exam Bank Demo turns an uploaded, text-based PDF into source-linked English assessment drafts. It is a standalone Streamlit application. The nursing values and ethics chapter was used as a project demonstration; the application accepts other text PDFs.

## Start locally

Use Python 3.12, the version used for this handoff verification. On Windows, double-click `Start-Demo.cmd` or start a virtual environment and run the commands below. On macOS or Linux, activate your virtual environment and use the same commands.

```sh
python -m pip install -r requirements.txt
python -m streamlit run app.py
```

Open http://127.0.0.1:8501/. Use **+** to attach `examples/synthetic-study-notes.pdf`, then submit:

```text
Generate 2 short answers and 1 scenario case study.
```

The example PDF contains original, synthetic instructional material. `examples/question-drafts.local.json` is a generated example of the interchange format. Uploads must have extractable text and be at most 100 MB. Requests can specify a topic, an exact section heading, a numbered chapter or a continuous range of one-based PDF file pages. Explicit location restrictions apply together. Select **Generate from full document** to let the app plan topics without a narrower request.

## Generation modes

| Mode | Retrieval | Drafting and review |
| --- | --- | --- |
| **ModeA(Local)** | Local term vectors and Chroma | Rules for short answers and selected scenario case studies. Local structural, duplication and citation checks. |
| **ModeB(API)** | Same local planner, vectors and Chroma | Quiz-me uses the signed-in Codex CLI for short-answer, multiple-choice and scenario items. A separate model call reviews each draft. |
| **Quiz-me with model API** | Local Chroma with embeddings and topic planning from the configured service | The configured OpenAI-compatible service supplies the generation and review model. |

ModeB requires Codex CLI on PATH, a signed-in session, connectivity and available usage. Run `codex login status` to check the sign-in. The bundle contains no credentials. In ModeB the retrieved passage, rather than the PDF binary, is sent in the model prompt. The optional compatible service is enabled by `PEDIATRIC_QUIZ_BASE_URL`, `PEDIATRIC_QUIZ_CHAT_MODEL` and `PEDIATRIC_QUIZ_EMBEDDING_MODEL`; supply `PEDIATRIC_QUIZ_API_KEY` if the service requires one.

## Output and integration

Use **Download question drafts (JSON)** for structured interchange or **Download question drafts (PDF)** for reading and review. The PDF separates questions from the answer key and evidence. The app reports a shortfall when insufficient eligible drafts pass its checks. Outputs carry draft status.

See [INTEGRATION.md](INTEGRATION.md) for the proposed adapter into the Medical Chatbot Evaluation Lab and [VERIFICATION.md](VERIFICATION.md) for the handoff checks. This ZIP includes app source, dependency declarations and synthetic examples. It excludes uploaded materials, index contents, runtime environments and authentication state. Before a public release, confirm the project's own licensing and the terms of any data and dependencies used.
