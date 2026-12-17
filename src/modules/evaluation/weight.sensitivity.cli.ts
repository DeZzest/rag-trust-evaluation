import fs from "fs";
import { calculateTrustScore } from "../rag/trust.score";

const CONFIGS = [
  { id: "base", faithfulness: .4, precision: .3, similarity: .3 },
  { id: "faithfulness_up", faithfulness: .5, precision: .2, similarity: .3 },
  { id: "precision_up", faithfulness: .3, precision: .4, similarity: .3 },
];
function numeric(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}
export function sensitivity(input: any) {
  if (input?.schemaVersion !== "full-trust-sensitivity-input/1" ||
      !Array.isArray(input.scenarios) || input.scenarios.length !== 6 ||
      input.scenarios.map((s: any) => s?.id).join(",") !== "S1,S2,S3,S4,S5,S6") {
    throw new Error("Expected exact S1–S6 template");
  }
  const rows = input.scenarios.flatMap((s: any) => CONFIGS.map(w => {
    const missing = ["faithfulness","precision","citationCoverage","citationValidity"]
      .filter(k => !numeric(s[k]));
    if (typeof s.referenceAvailable !== "boolean") missing.push("referenceAvailable");
    if (s.referenceAvailable === true && !numeric(s.semanticSimilarity)) missing.push("semanticSimilarity");
    if (s.referenceAvailable === false && s.semanticSimilarity !== null) missing.push("semanticSimilarity must be null when no reference");
    if (typeof s.citationInvalidAfterRetry !== "boolean") missing.push("citationInvalidAfterRetry");
    if (typeof s.sourceNote !== "string" || !s.sourceNote.trim()) missing.push("sourceNote");
    if (missing.length) return { scenario: s.id, weights: w, status: "blocked_missing_or_invalid_inputs",
      missing, inputs: s, baseScore: null, citationScore: null, beforeCompensation: null,
      afterCompensation: null, finalScore: null };
    const result = calculateTrustScore({
      mode: "full", faithfulnessScore: s.faithfulness, precisionAtK: s.precision,
      answerSimilarityToGroundTruth: s.referenceAvailable ? s.semanticSimilarity : undefined,
      citationCoverage: s.citationCoverage, citationValidity: s.citationValidity,
      citationInvalidAfterRetry: s.citationInvalidAfterRetry, weights: w,
    });
    const before = .8 * result.baseScore! + .2 * result.citationScore!;
    const after = result.semanticCompensationApplied ? Math.max(.75, before) : before;
    return { scenario: s.id, weights: w, status: "computed", inputs: s,
      baseScore: result.baseScore, citationScore: result.citationScore,
      beforeCompensation: before, afterCompensation: after,
      compensationApplied: result.semanticCompensationApplied,
      capApplied: result.cappedByCitationPolicy, capValue: result.capValue ?? null,
      finalScore: result.score };
  }));
  return { schemaVersion: "full-trust-sensitivity-report/1", rows,
    computedRows: rows.filter((r: any) => r.status === "computed").length,
    note: "Deterministic arithmetic using production calculateTrustScore; no LLM inference or expert labels." };
}
if (require.main === module) {
  const [inputPath, outputPath] = process.argv.slice(2);
  if (!inputPath || !outputPath) throw new Error("Usage: ts-node weight.sensitivity.cli.ts INPUT OUTPUT");
  const result = sensitivity(JSON.parse(fs.readFileSync(inputPath,"utf8")));
  fs.writeFileSync(outputPath, JSON.stringify(result,null,2)+"\n", {encoding:"utf8",flag:"wx"});
  console.log(JSON.stringify({computedRows:result.computedRows,totalRows:result.rows.length,outputPath}));
  if (result.computedRows !== 18) process.exitCode = 2;
}
