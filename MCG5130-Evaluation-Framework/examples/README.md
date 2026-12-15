# Illustrative files

These files illustrate the data boundary; they are not measured chatbot responses or judge scores.

- `candidate-paper-example.json` is an actual candidate-facing export from a deterministic selection of five basic questions and three cases. It excludes reference answers and evaluator-only material.
- `chatbot-answer-template-example.json` has the matching example paper fingerprint and an illustrative `run_id`. Answer strings are empty.
- `example-exam-backup.json` can be restored in the app to obtain that example frozen paper and two empty-answer bots. It includes evaluator reference material and must not be given to a candidate chatbot.

For a newly created exam or bot, download its own answer template from the UI; do not reuse a stale fingerprint or an arbitrary run ID. The example backup intentionally contains no judge results. Use your own browser's full backup to transfer real work; these source files do not contain it.
