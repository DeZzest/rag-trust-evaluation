# RAG Trust Evaluation

Trust-aware RAG engine with a production-style website ingestion pipeline:

```
University Website
  -> Scraper (HTML/PDF + raw cache)
  -> Text Normalizer
  -> Structured TXT Corpus
  -> Ingest (section/subsection chunks + metadata)
  -> Chroma Index
  -> RAG Retrieval + Trust
  -> Evaluation + UI
```

## Data pipeline

1. `npm run scrape:lute`
   - Reads controlled sources from `data/source_urls.json`.
   - Respects `robots.txt`.
   - Saves raw files to `data/raw_html/` and `data/raw_pdf/`.
   - Builds structured documents in `data/university_corpus/`.
2. `npm run ingest:corpus`
   - Builds `data/ingested_corpus.jsonl`.
   - Semantic chunking by `Section` / `Subsection` (not fixed char windows).
   - Enriches chunk metadata:
     - `source`
     - `documentTitle`
     - `category`
     - `year`
     - `section`
     - `subsection`
     - `url`
     - `scrapedAt`
3. `npm run index:corpus`
   - Indexes into Chroma collection `lute_university_docs` by default.

## Quick start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env`:
   - `PORT` (default `4000`)
   - `OLLAMA_BASE_URL` (default `http://localhost:11434`)
   - `CHROMA_BASE_URL` (default `http://localhost:8000`)
   - `CHROMA_COLLECTION` (default `lute_university_docs`)
   - `TRUST_WEIGHT_FAITH`, `TRUST_WEIGHT_PREC`, `TRUST_WEIGHT_SIM`
   - `EVAL_MODEL`
3. Build corpus/index and run:
   ```bash
   npm run scrape:lute
   npm run ingest:corpus
   npm run index:corpus
   npm run dev
   ```

## Frontend dashboard

1. Install frontend dependencies:
   ```bash
   cd frontend
   npm install
   ```
2. Run Vite dev server:
   ```bash
   npm run dev
   ```
3. Open:
   - `http://localhost:5173`

The frontend calls backend endpoints:
- `POST /rag/query`
- `POST /rag/evaluate`

Set `VITE_API_BASE_URL` if backend runs on a non-default host/port.

## Core endpoints

- `GET /health`
- `POST /rag/query`
- `POST /rag/evaluate`
- `POST /rag/evaluate/batch`
- `POST /rag/evaluate/multimodel`
- `GET /benchmark/history`

## Evaluation dataset

- `data/eval_queries.json` now includes 20 queries.
- Each query includes `expectedSourceSection` plus `relevantDocumentIds`.

## Local checks

```bash
npm run test:phase3
```

## Reviewed PDF corpus and reproducible experiments (December 2026)

This repository has two distinct paths: legacy HTML/PDF ingestion for demonstrations and a reviewed OCR snapshot for controlled research. Legacy collections are not verified snapshots.

Install Node.js/npm, Python 3, Poppler (`pdfinfo`, `pdftotext`, `pdftoppm`), Tesseract with `ukr` and `eng` traineddata AND the `configs/tsv` file when using a custom TESSDATA_PREFIX. Install Docker/Compose and Ollama. Check `tesseract --list-langs`, `python --version`, and `npm ci`. Start Ollama, pull `llama3.2` and `nomic-embed-text`, then `docker compose up -d chromadb`. The older compose healthcheck may not reflect the v2 API; verify `/api/v2/heartbeat`. Initialize the default DB when missing using the existing ensureDatabaseExists function (see stage18 guide and code). Never delete/reindex the existing demo just to rerun an experiment.

### Controlled OCR workflow

1. Stage real source PDF with `npm run ocr:stage -- --manifest <manifest.json> --raw-pdf <dir> --document-id <id>`. Native text is preferred; low-text pages use Tesseract.
2. Create worksheet: `npm run ocr:review-template -- --staging <id.ocr.json> --output <id.review.json>`.
3. Human checks each page against original, records explicit approved/excluded, actual reviewer/time and verified archived edition evidence. No automatic approval. Export using `npm run ocr:review-export -- --staging <...> --review <...> --pdf <...> --output-dir <reviewed-dir>`.
4. Assemble `npm run corpus:snapshot -- --manifest <manifest> --raw-pdf <dir> --reviewed-dir <reviewed-dir> --output-dir <snapshot-dir>` (repeat reviewed-dir per document). Verify with `npm run corpus:verify -- --snapshot-dir <snapshot-dir>`.
5. Dry run `npm run corpus:index-snapshot -- --snapshot-dir <snapshot-dir> --expected-snapshot <exact sha256:id>`; add `--execute` only once verified, and `--allow-partial` only for explicitly approved partial corpus. Snapshot index is create-only, separate from legacy. Keep embedding tag fixed.
6. Set backend `RAG_APPROVED_SNAPSHOT_DIR`, `RAG_APPROVED_SNAPSHOT_ID`, and explicit `RAG_ALLOW_PARTIAL_SNAPSHOT=true` if applicable; use POST /rag/query/snapshot. See [snapshot protocol](docs/snapshot-bound-rag-protocol.md) and [index audit](docs/snapshot-chroma-audit-protocol.md).

### Models and final experiment

`EVAL_MODEL` defaults to `mistral` for the multimodel evaluation service; the Ollama evaluation configuration also defaults to mistral. Ordinary RAG generation defaults to llama3.2. These are distinct defaults, not evidence of the model used in an actual run. November recorded paired runs explicitly requested llama3.2 for both generation and claim evaluation, with nomic-embed-text embeddings; the December runner explicitly sets the same tags and records available model digests. Pass evaluationModel explicitly for comparability.

The older 20-query English set is separate from the 29 Ukrainian provisional pilot queries. See [final experiment handoff](experiments/final-2026-12-17/README.md) for the three original questions, archived logs, independent rating templates and sensitivity calculation. Run `npm run test:phase3`, `npm run test:benchmark`, `npm run test:ocr` and snapshot/embedding/claim-aware checks as configured in CI. Green CI is not an experiment or expert gold.

Raw logs: five original November JSON files and the five new December paired-run JSON files are archived with per-file SHA-256. See [actual paired results](experiments/final-2026-12-17/paired-2026-12-17T20-37-22-746Z/README.md). See [final review](experiments/final-2026-12-17/final-review/README.md) for 18 computed sensitivity results, documented reconstruction/S5 stress fixture and preliminary AI source audit. Independent human ratings and original S5 inputs remain unavailable.

### Undated archived PDFs and fixed-claim validation
For an original PDF with no established edition date, an explicitly supplied `verifiedDocumentYear: null` is accepted only when `documentVersion` is `archived-sha256:<exact PDF SHA-256>` and a nonempty evidence note explains the archival identity and missing date. The manifest preserves null; retrieval metadata omits the year (never uses a guessed year). This is author-reviewed archival text, not verification of normative currentness. All existing review/page/hash checks remain required. The final annotation scoring report includes support-weighted F1 as well as macro-F1. Use the fixed-claim evaluator against frozen, unlabeled source pools; independent human labels must not enter the model prompt.

### Final independent validation (18 December 2026)
See [final validation results](experiments/final-validation-2026-12-18/README.md): author-confirmed 28-page archival snapshot, 89 chunks, two submitted human ratings, pre-adjudication Cohen kappa 0.4784, 29 fixed-claim predictions, accuracy 31.03%, macro-F1 0.1286 and weighted-F1 0.4433. Prior failed schema attempt retained in private handoff. No assertion of independent legal validity, model superiority or full RAG pipeline accuracy. Full raw evidence retained by author with published SHA-256 manifest.
