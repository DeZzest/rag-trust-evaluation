# Final thesis review addendum — 17 December 2026

## Sensitivity: 18/18 deterministic calculations

Exact input, output and CSV from actual execution are archived in `sensitivity-exact.tar.gz`; see `sensitivity-manifest.json`. The code Git blob identities were verified. This is a deterministic calculation, not an LLM run. Reproduce after extraction with `npm run experiment:sensitivity -- <input> <new-output>`.

| Scenario | F | P | S | Ccov | Cval | retry failure | Base weights | F up | P up |
|---|---:|---:|---:|---:|---:|---|---:|---:|---:|
| S1 | .95 | 1 | .90 | 1 | 1 | false | .960 | .956 | .964 |
| S2 | .85 | .80 | .80 | .50 | 1 | false | .786 | .790 | .782 |
| S3 | .90 | .20 | .75 | 1 | 1 | false | .716 | .772 | .660 |
| S4 | .30 | .80 | .40 | .75 | 1 | false | .549 | .509 | .589 |
| S5* | 1 | 1 | 1 | 1 | 1 | true | .600 | .600 | .600 |
| S6 | 1 | .50 | .85 | 1 | 1 | false | .844 | .884 | .804 |

Reference is available in every deterministic input. S1–S4, S6 F/P/S from thesis Table 3.6; omitted citation inputs and retry flags reconstructed to match scenario descriptions and reported scores (not original logs). S5 is **explicit reproducible substitute** using existing `testTrustScore.fullCapped` fixture (all five metrics 1, retry failure true), matching the thesis's hypothetical maximum example. Original S5 inputs are not recoverable from the supplied thesis. Do not claim they were recovered. All baseline scores match the table. Before compensation and before cap, all non-S5 values equal the final scores; S5 has 1.000 for all weights before and after compensation, then 0.600 after cap. Compensation condition holds for S1/S5/S6 but changes no score; S3 similarity equals .75, so the strict >.75 condition fails. Max weight sensitivity .056 for S3. No optimality or empirical accuracy claim.

## Source readiness and independent annotation

Three PDFs (2+9+17 pages) match selected SHA-256; candidate text is available on all 28 pages (26 native, 2 OCR). Two pages historically human text-checked; 26 not human approved. PDF7 edition unresolved; PDF11 archived 2022 and PDF17 archived 2023, legal currentness unverified. No approved snapshot. Candidate corpus is not an immutable reviewed snapshot. An AI-assisted source check of 29 existing proposed claims is recorded in `ai-source-audit.compact.json`: 25 supported, 2 contradicted, 2 unsupported, 0 uncertain. 27 evidence quotes checked for literal presence after whitespace normalization; remaining two are corpus-limited absence controls. This is one ChatGPT review, not independent human gold, and does not establish classifier accuracy. No human ratings, kappa, confusion matrix, precision/recall/F1. The blank templates and instructions from PR #38 remain the fallback requested in the task. Full provisional source pool and blank forms are kept in the local handoff, not published with private thesis files. Do not expose AI verdicts to future independent raters; freeze claims against verified sources first. No RAG architecture or scoring code changed.

## Thesis log mapping

Table 3.7 exactly matches historical `rag-answer.json`, `rag-answer (1).json`, `2026.json`. Table 3.8 exactly matches `stage19-paired-demo-20261119T173435Z.json` (failed structured evaluation, null). `stage19-paired-demo-20261119T180007Z.json` is a separate successful November pair. Figure 3.3 is a different screenshot (91.7%, 80%, 11630 ms); original matching JSON was not found among supplied logs. Record missing original; do not recreate it. New December pairs are separately archived under the PR39 directory and should be introduced as a new table. Full thesis DOCX, personal data and human annotations are not committed.
