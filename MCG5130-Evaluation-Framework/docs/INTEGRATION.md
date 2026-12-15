# Integration contract

## Current application boundary

The framework is a consumer of candidate answers. It does not require access to model weights, prompts or retrieval code, and does not send questions to candidate bots. The active examination evaluates answer quality against supplied evaluator material. It does not automatically measure retrieval recall or prove that a score difference was caused by RAG.

To integrate another component, preserve the paper fingerprint, run ID, question IDs and original answer text. Candidate generation can be automated in a separate adapter; return its outputs through the existing answer-file contract.

## Modules

| File | Responsibility |
| --- | --- |
| `dist/exam-engine.js` | Bank validation, fixed-paper snapshots, jobs, judge prompt and schema, weights, score aggregation and safety flags |
| `dist/exam-import.js` | Bounded DOCX/XML parsing, paragraph mapping and duplicate/conflicting-ID checks |
| `dist/exam-view.js` | Bank and exam controllers, candidate records, uploads, queue, grouping, browser persistence and exports |
| `server/judge-api.js` | Same-origin judge endpoint, provider request and validated result envelope |
| `scripts/serve.mjs` | Loopback HTTP server and local development identity |
| `scripts/launch.mjs` | Project-aware start/reuse/stop behavior |
| `dist/engine.js`, `dist/judge.js` | Legacy deterministic metrics and three pass/fail rubrics |
| `worker/index.js`, `scripts/build-worker.mjs` | Optional bundled Worker build, not a required local dependency |
| `research/` | Source-adapted reference-bank records and bank-generation inputs |

## File formats

| `format` value | Purpose | Important fields |
| --- | --- | --- |
| `medical-question-bank-v1` | Import/export evaluator question bank | `items`, each with ID, kind, question, key points, answer and sources; cases also need scenario and analysis |
| `medical-exam-paper-v1` | Candidate-facing frozen paper | `exam_id`, `fingerprint`, instructions, questions containing only ID, kind, scenario and question |
| `medical-exam-answers-v1` | Upload candidate answers | `exam_fingerprint`, `run_id`, optional bot metadata/settings, `answers` with `question_id` and `answer` |
| `medical-exam-judge-tasks-v1` | External judge handoff | Exact job IDs, messages and output schema |
| `medical-exam-judge-results-v1` | Import external judgments | `results` with exact `job_id`, nonempty `model`, `prompt_version: medical-exam-1.0`, and structured `decision` |
| `medical-exam-backup-v1` | Restore the whole examination | `state` containing bank, frozen paper, bots, answers and judge records |

Use the actual UI-generated answer template for the selected paper and bot. Run IDs in examples are illustrative; a new UI bot has its own UUID. Do not replace run IDs with a display name.

The bank accepts 1-1000 items. Bank, answer, result and backup uploads have a 25 MB file limit. Answer text is limited to 12,000 characters per question. The external judge import accepts at most 80 records, matching ten bots times eight questions.

## Judge endpoint

`GET /api/judge/config` exposes readiness and the configured judge model, never the credential. `POST /api/judge` takes JSON `{ "job": ... }`. An examination job uses `rubric_id: medical-exam-1.0` and includes its exact question record, candidate answer and SHA-256 identity. Use `makeExamJob()` and `validateExamJob()` instead of constructing fingerprints manually.

The API selects the examination schema by rubric ID. It checks origin, identity, content type, payload size and job consistency before calling the provider. Local development injects a local identity; this is not production authentication for a network-exposed service. Keep the local server bound to loopback.

An examination decision contains `status`, all five `dimensions`, `key_points`, `safety_concerns`, `reference_concerns` and `improvements`. Each dimension contains `score`, `reason` and `candidate_quote`. For `cannot_judge`, every score and coverage judgment must be null. Nonempty quotes must be exact substrings of the candidate answer. These checks validate format and traceability, not the truth of the judgment.

## Experiment metadata and grouping

Bot names, descriptions and a free-text settings record are retained for reporting. They are not included in `examMessages()`. The current results group is keyed by origin, actual judge model name and prompt version. It does not independently group every provider parameter; record and control any additional settings in the experiment protocol.

Changes to answer text or frozen reference content generate a new job identity, so prior results do not count for the changed job. Imported model names are externally declared. Restoring a full backup marks restored completed results as imported provenance, while validating them against the restored exact jobs.

## Persistence and outputs

The current examination state uses browser `localStorage` key `mcel.exam.v1`. Source files do not include those browser records. Export a full backup for migration; CSV is an analysis view, not a full restore format. Replacing the frozen paper downloads the prior backup and resets candidate answers and judgments; adding bank items alone does not alter the frozen paper.

CSV includes bot identity and settings, question ID, status, percentage, dimension scores/reasons, safety flag, judge origin/model, rubric and improvement suggestions. The full backup retains the richer decision records and evaluator materials.

## Optional asset regeneration

The delivered `dist/exam-assets.json`, four English bank documents and two Word templates are ready for local use. Only regenerating these assets requires Python with `python-docx`:

```sh
python -m pip install python-docx
# Set EXAM_DOCUMENT_PYTHON to that Python executable if needed.
node scripts/build-exam-assets.mjs
```

The two Python-discovery changes are export-only portability fixes. The scoring engine, prompts, bank contents and UI behavior were copied without alteration.
