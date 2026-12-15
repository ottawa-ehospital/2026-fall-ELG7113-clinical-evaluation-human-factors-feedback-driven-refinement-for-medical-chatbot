# GitHub handoff

This archive is ready to be incorporated into an existing repository or initialized as a new repository. No GitHub repository has been created and no remote upload has been performed for this handoff. A target repository was not specified; the user's request described integration and upload as subsequent work.

## Contents and exclusions

Included: editable application source, local launchers, server adapter, tests, built-in 80-item educational bank, Word import templates, optional asset-generation scripts, report, examples and checksums.

Excluded: original `.git` history, user-specific Site association, real environment files, API credentials, portable Node binaries, `node_modules`, browser exports, logs, prior presentation/transfer archives, clinical-page caches, and the separate `pediatric_rag_quiz_demo` chatbot project. The source package is not a binary one-click runtime distribution; install Node.js 22 or newer.

The old Site association remains untouched in the original project. The export uses an empty hosting manifest solely so the build can run. Publication requires separate setup for the intended environment.

## Validate before integrating

From the extracted repository root:

```sh
node scripts/build-worker.mjs
node scripts/validate-artifact.mjs
node --test tests/*.test.mjs
```

These commands do not require a live judge key. Provider calls in tests are mocked. Keep runtime-generated `reports/`, `dist/server/` and `dist/.openai/` outside source commits.

## New repository

Create the intended repository in GitHub, then replace the URL token below with its actual URL. These commands are instructions for the later upload, not commands already executed:

```sh
git init -b main
git add .
git commit -m "Add MCG5130 chatbot evaluation framework"
git remote add origin YOUR_GITHUB_REPOSITORY_URL
git push -u origin main
```

## Existing repository

Place the extracted source under an agreed directory such as `evaluation-framework/`, or merge it into the repository root if it is the primary application. Preserve that repository's existing `.git` directory and configuration. Review overlapping files before replacing them. Keep `dist/`, `server/`, `worker/`, `research/`, `scripts/` and root question documents at the relative paths used here unless their import/build paths are deliberately updated.

Review `SOURCE_SNAPSHOT.json` for provenance. Its ancestral Git SHA describes the source project's history, not a clean commit containing this deliverable. `FILE_MANIFEST.json` and the archive SHA-256 identify this actual exported snapshot.

Do not add study results by copying a browser profile. Export a full exam backup separately and decide which response data belongs in the final course submission. The included examples contain no real model performance measurements.
