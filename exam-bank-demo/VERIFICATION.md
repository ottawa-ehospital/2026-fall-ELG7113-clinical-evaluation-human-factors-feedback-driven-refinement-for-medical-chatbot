# Handoff verification

Verification date: 2026-12-10. The package was tested with the project’s installed Windows virtual environment. The tested environment used Python 3.12.14.

| Check | Observed result |
| --- | --- |
| Parse and cite the bundled synthetic PDF | 6 pages, 6 chunks. All 3 exported quotes matched the cited source pages after whitespace normalization. |
| Local generation and export | Two short answers and one scenario. Reopened the generated JSON and the 2-page PDF and checked that stems, answers and evidence agreed. |
| English request parsing | Accepted `3Multiple choices` and `2 Scenario/Case study`. A complete mixed request resolved to 5/3/2. Verified `from this chapter` and an explicit page range. |
| ModeB component routing | Real Quiz-me and app validators accepted three mock-supplied item types. A simulated review rejection caused a retry, for 8 mocked draft/review invocations in total. |
| Archive contents | Checked against an explicit file list; uploaded PDFs, Chroma data, virtual environments, credentials and Git history are excluded. |

The smoke tests used an in-memory Chroma client behind the same application interface. They did not make an online model call. Model judgement quality still needs human evaluation.

## Runtime versions observed

| Package | Version |
| --- | --- |
| streamlit | 1.67.0 |
| pymupdf | 2.2 |
| chromadb | 1.5.9 |
| langchain-text-splitters | 1.2.0 |
| pydantic | 2.14.4 |
| openai | 2.54.0 |
| quiz-me | 0.1.1 |

To repeat the local demonstration, run the quick-start example in [README.md](README.md) and inspect the JSON and PDF downloads. The package installs from `requirements.txt`; the versions above record the verified environment.
