# Paired pilot results — 17 December 2026

Actual local experiment at 20:37–20:39 UTC (22:37–22:39 Kyiv time). Executed code commit `88d06f8ea4fe00d0620e765e3f63581e42e05470`, after PR #38. All three original queries completed with both scores and Faithfulness; this is a successful technical paired pilot, not an independent benchmark.

## Raw evidence

The archive `raw_json.tar.gz` contains five byte-identical new JSON files from the user's original ZIP. See `raw-manifest.json` for the original ZIP and per-file SHA-256. The five historical duplicates in the upload match the original historical manifest, and are already archived in the parent directory. No file was reconstructed. The archive contains retrieved public source text and experimental metadata; no private PDF files, human annotations or credentials were included. Extract to a new directory with `tar -xzf raw_json.tar.gz -C <existing-directory>`.

## Configuration

- `lute_demo_v1`, collection UUID `af9a024a-7a00-4150-950d-b5cbba3ff474`, 2 records, cosine distance. Source text matched November pilot during preflight. Legacy corpus, two text-checked PDF pages, edition unverified; not a reviewed snapshot.
- `topK=2`, both generation and evaluation `llama3.2`, `includeClaimGrounding=true`, `includeFaithfulness=true`, `nomic-embed-text` embeddings.
- Ollama 0.16.1; Chroma 1.0.0. Model digest strings in configuration: llama3.2 `a80c4f17acd55265feec403c7aef86be0c25983ab279d83f3bcd3abbcb5b8b72`, nomic-embed-text `0a109f422b47e3a30ba2b10eca18548e944e8a23073ee3f3e947efcf3c45e59f`. These are Ollama reported model digests, not independent weight verification.
- Content hash `3c7e8b199fd06218254540a7651835c49382d0c0da8a87355fb3df46eb73dba8`; embedding records hash `3359409b8e7ed22c8cb052fe9cf869fda1e7c79047530741b4931f792b917396`. Each pair uses the same final answer and context; one service invocation per question (internal citation retry possible).

## Results

Scores are fractions, not probabilities or measured accuracy. Delta = S1 − S0.

| Case | S0 | S1 | Delta | Faithfulness | Citation coverage | Citation validity | Time (ms) |
|---|---:|---:|---:|---:|---:|---:|---:|
| T1 | 0.916550326 | 0.50 | -0.416550326 | 0.65 | 1 | 1 | 69788 |
| T2 | 0.8773780783333334 | 0.25 | -0.6273780783333334 | 0.80 | 0.8333333333333334 | 1 | 67821 |
| T3 | 0.35 | 0.2275 | -0.1225 | 0.58 | 0 | 0 | 14019 |

| Case | Supported | Contradicted | Unsupported | Uncertain | S1 before cap | Cap value | Reasons |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| T1 | 3 | 0 | 1 | 8 | 0.6832577119 | 0.50 | unsupported, uncertain |
| T2 | 3 | 1 | 2 | 4 | 0.6752957509166667 | 0.25 | contradicted, unsupported, uncertain |
| T3 | 0 | 0 | 0 | 1 | 0.2275 | 0.70 | uncertain; cap does not lower score |

T3 baseline raw score 0.442139322 is reduced to 0.35 by citation policy after retry (citation_validation_failed_after_retry). T1/T2 have no baseline cap. All rows and claim grounding are reported completed; available pairs 3/3. Sum of elapsed query times 151628 ms.

## Interpretation and limitations

- T1 answers both parts, but overgeneralizes the specific statutory English-language requirement and contains mixed-language text. The judge produces garbled, extraneous and repeated propositions; the penalty cannot be treated as a human-validated semantic judgment.
- T2 incorrectly says funding is by the university rather than physical or legal persons. The judge also labels a proposition about the state language contradicted even though the quoted evidence supports it, and duplicates it as supported. This false contradiction activates the 0.25 cap. Some other extracted propositions are not clearly part of the generated answer. This is a judge error, not proof of the answer's factual contradiction on that point.
- T3 returns a transparent refusal after citation validation fails, instead of unrelated cited snippets observed before PR #36. The judge nevertheless invents an answer-claim from the retrieved context, which is absent from the refusal. The numeric score on this refusal is not evidence that its handling is incorrect, and should not be interpreted as an assessment of factual claims in the refusal. The guard is not a general relevance detector.
- Across 23 judge-output records there are 6 supported, 1 contradicted, 3 unsupported and 13 uncertain; these are not 23 independently verified atomic claims. Same model is used for generation and judging. No independent gold, Cohen kappa, precision/recall/F1, statistical significance or proof of superiority. Do not rerun selectively to obtain a more favorable result.
- Compared with November, the third question has a different response and software version; the comparison is descriptive, not a controlled causal estimate. Sensitivity inputs S1–S6 and the two-human annotation experiment remain pending.

Derived checks: summary and per-query records agree on request, answer, provenance and scores; counts equal the stored judge verdicts, lightweight formula and claim-aware weighted sum and cap match the reported values. Original errors and language are retained.
