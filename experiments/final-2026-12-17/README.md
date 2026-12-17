# Final review package — 17 December 2026

## Evidence and current limits

- `historical_raw_json.tar.gz` contains five byte-identical original JSON logs; see `raw-manifest.json`. Extract with `tar -xzf experiments/final-2026-12-17/historical_raw_json.tar.gz -C <existing-directory>`. Verify each SHA-256. No original is reconstructed. Final thesis checked: Table 3.8 matches the failed November pair; original JSON for Figure 3.3 is absent from supplied logs. See [final review](final-review/README.md).
- Three old table 3.7 scores: 0.916550326, 0.919044745, 0.8421393220000001; faithfulness null, 0.95, 0.46. Prior pair: unavailable (invalid judge JSON); successful 19 Nov pair: 0.919044745 vs 0.5, delta -0.419044745; counts 0 supported, 0 contradicted, 1 unsupported, 1 uncertain; 25.426 s; faithfulness not requested.
- December three-query paired experiment completed locally: [raw evidence, results and limitations](paired-2026-12-17T20-37-22-746Z/README.md). All three pairs and Faithfulness values are available. No expert verdict is asserted.
- Actual sensitivity run completed 18/18 with documented reconstructed inputs and explicit S5 substitute from the existing fullCapped fixture (original S5 inputs unavailable). See [final review and exact archive](final-review/README.md).
- Three archived PDFs verified against selected SHA-256 values: PDF 7 (2 pages), PDF 11 (9), PDF 17 (17). Title-page inspection: PDF 11 order 250/01, 23 Aug 2022; PDF 17 order 108/01, 11 May 2023. PDF 7 edition remains unverified. The archived version is not proof of current legal currency. Human review of 26 remaining pages and version evidence is pending. Legacy JSONL is not approved snapshot.
- `data/eval_queries.json` is the older 20-query English dataset; use the 29 exact Ukrainian `pilot-q01…pilot-q29` cases in `data/benchmark/pilot-eval-queries.json`. Claims in this folder are proposed, unlabeled draft propositions (one per case), not actual generated claims or gold.

## 1. Paired experiment (PowerShell, from repo root)

Keep Ollama and Docker/Chroma running. No backend restart required by this CLI: it imports the same production RAG service directly from current clean Git HEAD and explicitly fixes local Ollama/Chroma URLs and model tags. Do not reindex a working collection. It checks the collection has two records and exact original source text/IDs, logs model digest metadata, code SHA, corpus and embedding-record hashes. Run once per case in original order, one generated answer per pair; both judges are enabled. No automatic retries of failed experiments. Keep all logs.

```powershell
$env:Path = "$HOME\Tools\node-v26.13.1-win-x64;C:\Program Files\Tesseract-OCR;$env:Path"
npx.cmd --no-install ts-node src/modules/evaluation/final.paired.cli.ts
```

To repeat a specifically failed case (retain earlier attempt), append T1, T2 or T3. The command writes `logs/final-paired-<UTC>/configuration.json`, one complete JSON per query or separate error JSON, and `summary.json`. Faithfulness can be null even when a pair completes; report that separately. Archive all attempts, not just successes.

## 2. Snapshot and two independent human ratings

Follow [stage18 guide](../../docs/stage18-pilot-annotation-guide.md). Review originals, do not mark AI extraction as human-approved. Export only after actual page review and archived edition evidence; resolve PDF 7 edition or document the blocker, do not invent a year. Verify snapshot and index as in root README. Review all pages for out-of-scope controls; page hints are not evidence of absence. The final annotation CLI verifies the actual snapshot with Python and refuses missing pages or truncated candidate pools. The full selected source pool must be checked for absence claims; no claim of absence beyond the selected PDFs. If the snapshot cannot be verified, stop before gold creation. The annotation queue carries page and version metadata but does not independently establish source authority. 

Copy `annotation-claims.draft.json` to a **local** file; a human coordinator checks exact proposed claims and source pools against the 29 original queries and freezes them by setting status to `human_frozen_for_independent_rating`. Claims can be refined BEFORE annotation only. All are assigned test, no tuning on this set. Use verified JSONL:
```powershell
npx.cmd --no-install ts-node src/modules/evaluation/final.annotation.cli.ts prepare data/corpus_snapshots/pilot_v1/ingested_corpus.jsonl logs/frozen-claims.json logs/annotation-dec17
```
Give both annotators identical `frozen.json` and ONLY their own `rater-A.json` or `rater-B.json`. Fill distinct pseudonymous annotatorId and each verdict: supported / contradicted / unsupported / uncertain. For supported or contradicted also add sourceId and exact consecutive evidenceQuote (12+ characters) from frozen source. For unsupported/uncertain omit those keys. Read whole verified source pool; don't rely on page hints alone. Do not consult the other rater, predicted labels, or LLM. Do not publish raters' names or files.

Before adjudication save agreement:
```powershell
npx.cmd --no-install ts-node src/modules/evaluation/final.annotation.cli.ts agreement logs/annotation-dec17 logs/annotation-dec17/rater-A.json logs/annotation-dec17/rater-B.json logs/annotation-dec17/agreement.json
```
Coordinator records source version verification notes, adjudicatorId, verdict, rationale and evidence in `adjudication.json`. Original raters must not be modified. Then:
```powershell
npx.cmd --no-install ts-node src/modules/evaluation/final.annotation.cli.ts gold logs/annotation-dec17 logs/annotation-dec17/rater-A.json logs/annotation-dec17/rater-B.json logs/annotation-dec17/adjudication.json logs/gold-dec17.json
```
Existing agreement calculator yields observed agreement and Cohen kappa (null when undefined); existing adjudication validates two human decisions and quotations. Gold creation also emits a prediction template with null verdicts. Fill it with actual predictions aligned to the exact frozen claim IDs, recording the real run/model/configuration; do not use gold labels as predictions. The template itself contains no predictions. Gold is only valid as independently reviewed by humans. Use exact caseId/claimId predictions in `claim-predictions/1` format, `verdict:null` plus issue for failed classifications (or missing rows). Prediction mode must identify gold_claim_classification vs aligned_rag_claims; these are different experiments. 
```powershell
npx.cmd --no-install ts-node src/modules/evaluation/final.annotation.cli.ts score logs/gold-dec17.json logs/predictions-dec17.json logs/metrics-dec17.json
```
Reports availability coverage separately; matrix/P/R/F1 conditional on available predictions. No result at all if no valid predictions. Do not claim complete-cohort metrics from available-only results.

## 3. Sensitivity

The completed 18-row calculation is archived under `final-review/`. The unfilled template remains for future exact historical input recovery. Fill a local copy of `sensitivity-input.template.json` with exact scenario inputs and provenance. Require explicit referenceAvailable, similarity (null only when reference unavailable), coverage, validity and retry failure flag for every scenario. S5 must be confirmed, not estimated. 
```powershell
npx.cmd --no-install ts-node src/modules/evaluation/weight.sensitivity.cli.ts logs/sensitivity-input.json logs/sensitivity-report.json
```
Reports three sets of weights for six scenarios, pre/post compensation and final cap using the actual full-mode score implementation. Missing rows remain null/status blocked. This is deterministic, not empirical model accuracy.

## 4. Publication

Only explicitly inspected, non-sensitive raw experiment JSON and manifests may be copied from ignored logs into this folder for a separate commit. Do not publish private PDFs, annotation files, model credentials, local path data or server logs. Preserve originals and hashes; if redaction required publish separately labeled redacted derivative and record original hash. The three December paired runs are archived in the linked results directory; future experiments must preserve new attempts separately.
