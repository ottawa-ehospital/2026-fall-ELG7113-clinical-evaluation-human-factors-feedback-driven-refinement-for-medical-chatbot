# Integration into the Medical Chatbot Evaluation Lab

## Boundary

Keep the Exam Bank Demo as the producer of reviewable candidates. The evaluation platform owns bank import, frozen exams, chatbot submissions and scoring. The prototype interchange boundary is an exported JSON file. Programmatic generation is available through `generate_quiz(source, settings, progress, request, *, codex_executable=None)`; `export_quiz(run)` serializes the result. The Streamlit interface and storage need no coupling to the evaluation platform for the first integration.

## Format mapping

The producer labels its JSON `pediatric-rag-quiz-draft-v1`. The evaluation platform exports `medical-question-bank-v1` and validates bank items with `validateBankItems` in `dist/exam-engine.js`. Renaming the top-level format alone is insufficient.

| Draft fields | Target or required treatment |
| --- | --- |
| `type=short_answer`, `stem`, `answer` | `kind=basic`, `question`, and reviewed `answer` |
| `type=scenario_case_study`, `scenario`, `stem`, `explanation` | `kind=case`, `case_description`, `question`, and reviewed `analysis` |
| `type=multiple_choice`, `options`, `answer` | Preserve the options and answer in the original draft. The target schema needs a supported option and scoring design before ingesting MCQs as multiple choice. An initial adapter can leave these drafts in the review queue. |
| `scoring_criteria`, `answer`, `explanation` | Curate an explicit, nonempty `key_points` array. The source may contain prose rather than individually assessable points. |
| `source_info`, `evidence_quote`, and source SHA-256 | Preserve a provenance record. The target validator also requires a titled HTTP(S) source link. For a local-only PDF, resolve an authorized source URL or support local document references in the target before import. |
| `topic` and run metadata | Map topic and choose domain, provenance and version under the evaluation team's conventions. Assign stable item IDs and carry approved item versions across retries. |

The evaluator's current validator preserves only known fields. Keep structured PDF evidence in a companion record or extend the target schema before relying on it after import. Synthetic fixture references should remain in test data.

## Proposed release sequence

1. Export drafts and retain their source document hash and evidence.
2. Have a reviewer confirm question wording, answer, key points, source suitability and evaluation audience. Record approval and keep any edits distinguishable from the original draft.
3. Convert the approved items, validate them with the evaluation import validator and preview the import. Verify that repeating the same import cannot silently create duplicates.
4. Freeze an exam only from the curated import. The existing evaluator requires five basic items and three cases per frozen exam. Keep the existing bank and already-frozen exams independent of future source uploads.

This package stops at draft generation and export. The adapter, persistent approval workflow, question-bank release, and automatic source monitoring are proposed integration work.
