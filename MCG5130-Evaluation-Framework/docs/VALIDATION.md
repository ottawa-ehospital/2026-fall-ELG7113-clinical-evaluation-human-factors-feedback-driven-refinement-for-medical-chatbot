# Delivery validation

The exported source was checked in a separate writable directory, without changing the D-drive project.

| Check | Observed result |
| --- | --- |
| Worker build | Passed; 15 embedded browser assets |
| Generated Worker ESM and default fetch export | Passed |
| Existing Node test suite | 62 passed; 0 failed; 0 skipped |
| Provider requests in tests | Mocked; no paid API request made |
| Candidate model performance experiment | Not performed for this delivery |

The suite covers source-bank counts, required paper composition, reference exclusion from the candidate paper, SHA-256 identity checks, all five weights, complete-exam scoring, safety flags, strict judge output and quote validation, external-import atomicity, bot isolation, backup restore, language preservation, origin/authentication checks, queue behavior, local service ownership and generated Worker serving.

The startup tests use isolated ephemeral ports and stop their own test servers. They do not replace the user's normal port-4173 application. The checked Node executable was the source project's portable Node, used only as a test runner; it is not shipped in this source archive.

Archive inspection and final file checksums are recorded in `FILE_MANIFEST.json` and `PACKAGE_VALIDATION.json`. Test passing establishes the exercised implementation behavior, not real-judge agreement with humans, clinical reference validity, actual provider connectivity or LLM-only versus RAG superiority.
