# 2026-fall-ELG7113-clinical-evaluation-human-factors-feedback-driven-refinement-for-medical-chatbot

Xinrui Dong - 300494352

Keni Tchamba Styve Yvan - 300511870

## Medical chatbot evaluation project

This repository contains two standalone prototypes. The [Exam Bank Demo](exam-bank-demo/README.md) generates questions, reference answers and supporting quotations from a PDF. The [Evaluation Framework](MCG5130-Evaluation-Framework/README.md) manages an examination and applies a five-dimension scoring rubric to supplied chatbot responses.

Both demos can be explored locally without credentials. Start each in a separate terminal from the repository root. The local Exam Bank demo uses a bundled synthetic PDF. The evaluation demo has its own 80-item question bank.

## 1. Run the Exam Bank Demo

Use Python 3.12. On Windows, run the following in PowerShell:

```powershell
cd exam-bank-demo
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m streamlit run app.py
```

On macOS or Linux:

```sh
cd exam-bank-demo
python3.12 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python -m streamlit run app.py
```

Open [the Exam Bank](http://127.0.0.1:8501/) and use **ModeA(Local)**. Attach [synthetic-study-notes.pdf](exam-bank-demo/examples/synthetic-study-notes.pdf) with the **+** button and enter:

> Generate 2 short answers and 1 scenario case study.

Expect three drafts. Inspect the reference answers and quoted passages, then download the JSON or PDF. [An example JSON export](exam-bank-demo/examples/question-drafts.local.json) is included.

**ModeB(API)** adds Codex-assisted drafting, review and multiple-choice questions. It requires the Codex CLI on PATH, a signed-in session, internet access and available usage. This mode sends retrieved text to the model. Use materials you have permission to share.

## 2. Run the Evaluation Framework

Use Node.js 22 or newer. No npm installation is required.

```sh
cd MCG5130-Evaluation-Framework
node scripts/serve.mjs
```

Open [the Evaluation Framework](http://127.0.0.1:4173/).

1. In **Question bank overview**, select five basic questions and three cases, then freeze the paper.
2. Download the candidate paper. Give the same paper to each chatbot outside the application.
3. In **Evaluation**, create a chatbot record, download its answer template, fill in the original responses and upload it. Keep the paper fingerprint, run ID and question IDs intact.
4. Inspect the answer records or export external judging tasks. Live judging requires a configured server-side model. The [integration guide](MCG5130-Evaluation-Framework/docs/INTEGRATION.md) describes the result format and scoring workflow.

To run the automated checks from the framework directory:

```sh
node scripts/build-worker.mjs
node scripts/validate-artifact.mjs
node --test tests/*.test.mjs
```

The tests use mocked judge responses. The course demonstration compared question generation modes. Evaluation with real chatbot answers and integration of reviewed Exam Bank drafts into the evaluation bank remain future work. See the [draft-to-bank mapping](exam-bank-demo/INTEGRATION.md).

Press **Ctrl+C** in each server terminal to stop the demos.
