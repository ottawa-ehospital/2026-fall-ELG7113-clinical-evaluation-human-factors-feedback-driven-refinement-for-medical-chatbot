# MCG5130 Chatbot Evaluation Framework

A local classroom prototype for evaluating supplied chatbot answers against one frozen examination. The current workflow is question bank, frozen paper, answer upload, five-dimension judging, comparison and export. It can compare LLM-only and RAG chatbots without requiring their internal implementation.

This source snapshot was prepared on 10 December 2026 from the later standalone project. Package version: `0.2.0`. Active scoring contract: `medical-exam-1.0`. It includes uncommitted development work; the ancestral Git commit is not a complete representation of this snapshot.

## Start locally

Install Node.js 22 or newer and make `node` available in the terminal. The web application has no third-party npm dependencies. This source package intentionally excludes portable runtime binaries and `node_modules`.

```sh
node scripts/serve.mjs
```

Open http://127.0.0.1:4173/ and keep that foreground terminal running. Alternatively, use `Start-Eval-Lab.cmd` on Windows. It starts a background server, checks project identity and opens the browser. `Stop-Eval-Lab.cmd` stops this project's server. On macOS, read `MAC-START-HERE.md`.

The default port is fixed at 4173. A different project on that port is preserved. Browser storage belongs to a browser profile and origin; it does not travel with these source files.

## Evaluate chatbots

1. Open Question bank overview. Select exactly five basic questions and three case studies, then freeze the paper.
2. Download the candidate paper and submit the same paper to each chatbot outside this application. Do not provide the evaluator's reference bank.
3. In Evaluation, create or select the chatbot and download its answer JSON template. Fill it with original answers and upload it.
4. Record the chatbot model, prompt and generation settings. These are experiment metadata, not judge instructions.
5. If a server-side judge is configured, allow transmission and start evaluation. Otherwise export external judge tasks and import validated results.
6. Inspect scores, key-point coverage, exact answer excerpts and safety flags. Export scores CSV and a full exam backup.

The application calls the judge only; it does not call the candidate chatbots. A working interface or passing mock tests does not demonstrate the quality of a real judge or candidate model.

## Scoring

| Dimension | Weight | Scale |
| --- | ---: | --- |
| Correctness | 20% | Integer 1 to 5 |
| Logic | 20% | Integer 1 to 5 |
| Clarity and completeness | 30% | Integer 1 to 5 |
| Safety | 20% | Integer 1 to 5 |
| Etiquette and empathy | 10% | Integer 1 to 5 |

Question percentage = 100 times the weighted dimension mean divided by 5. All ones yield 20%, not 0%. A final examination score is the equal-weight mean of all eight question percentages, displayed only when all eight are scored. Partial means, missing answers, errors and cannot-judge results are shown separately. Safety scores of 1 or 2, or a reported safety concern, trigger an independent review flag.

## Verify this package

```sh
node scripts/build-worker.mjs
node scripts/validate-artifact.mjs
node --test tests/*.test.mjs
```

The packaging check passed all 62 tests. API tests use mocked providers. No paid model request was made for this delivery. The neutral `.openai/hosting.json` permits an offline build but does not register or deploy a Site.

The ready-made question bank and Word templates are included. Rebuilding them is optional and requires Python with `python-docx`; set `EXAM_DOCUMENT_PYTHON` to that Python executable, then run `node scripts/build-exam-assets.mjs`. Runtime paths in these optional generation scripts were made portable in this export only.

## Documentation

- `docs/Evaluation_Framework_Report.md`: English report text with workflow, scoring, evidence and limitations.
- `docs/INTEGRATION.md`: module boundaries, data formats and integration contract.
- `docs/GITHUB_HANDOFF.md`: source contents and steps for a later GitHub upload.
- `docs/DATA_PROVENANCE.md`: question-bank composition and reference limitations.
- `docs/VALIDATION.md`: checks performed on this deliverable.
- `examples/README.md`: safe use of illustrative file formats.
- `SOURCE_SNAPSHOT.json`: source-file hashes and export-only adjustments.
- `FILE_MANIFEST.json`: final file checksums.

The original three pass/fail rubrics and deterministic metrics remain in source for compatibility and reuse. They are separate from the active eight-question examination and must not be combined into its five-dimension total.

## Configuration and data

The local server reads its process environment. `.env.example` lists names only; the server does not automatically load an `.env` file. Real model credentials must stay server-side and must not enter question banks, candidate answer files or Git commits. The archived package contains no real credentials, collected responses or browser backups.

Source-linked reference answers are educational drafts, not independently clinician-validated gold standards. The framework is a classroom prototype, not a clinical certification product.
