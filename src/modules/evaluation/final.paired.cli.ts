import "dotenv/config";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import fetch from "node-fetch";

const ROOT = "experiments/final-2026-12-17";
function digest(text: string) { return crypto.createHash("sha256").update(text,"utf8").digest("hex"); }
function git(...args: string[]) { return execFileSync("git", args, {encoding:"utf8"}).trim(); }
function write(file: string, data: unknown) {
  fs.writeFileSync(file, JSON.stringify(data,null,2)+"\n", {encoding:"utf8",flag:"wx"});
}
async function readJson(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error("HTTP " + r.status + " for " + url);
  return r.json();
}
async function main() {
  if (git("status","--porcelain","--untracked-files=no")) throw new Error("Commit/stash tracked changes before experiment");
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT,"queries.json"),"utf8"));
  const selected = process.argv[2];
  if (selected && !["T1","T2","T3"].includes(selected)) throw new Error("Optional case ID: T1, T2, T3");
  const out = path.join("logs","final-paired-"+new Date().toISOString().replace(/[:.]/g,"-"));
  fs.mkdirSync(out,{recursive:true});
  const provenance: Record<string,unknown> = { codeCommit: git("rev-parse","HEAD"), configuration:cfg,
    startedAt:new Date().toISOString(), corpusStatus:"legacy demo; two text-checked pages; edition unverified" };
  const rows: any[] = [];
  try {
    // Force the documented local configuration BEFORE dynamically importing services.
    process.env.EMBEDDING_MODEL = cfg.embeddingModel;
    process.env.OLLAMA_BASE_URL = "http://127.0.0.1:11434";
    process.env.CHROMA_BASE_URL = "http://127.0.0.1:8000";
    const tags = await readJson("http://127.0.0.1:11434/api/tags");
    const models = (tags.models ?? []).filter((m: any) =>
      [cfg.generationModel+":latest",cfg.embeddingModel+":latest",cfg.generationModel,cfg.embeddingModel].includes(m.name));
    if (models.length !== 2 || models.some((m:any)=>typeof m.digest !== "string")) throw new Error("Required Ollama model identities missing");
    provenance.ollamaVersion = await readJson("http://127.0.0.1:11434/api/version");
    provenance.models = models;
    const { chromaConfig, getCollectionCount, getSnapshotRecordsPage } = await import("../vector-db/chroma.service");
    const list = await readJson(chromaConfig.apiBase+"/collections");
    const matches = (Array.isArray(list)?list:list.collections??[]).filter((c:any)=>c.name===cfg.collection);
    if (matches.length!==1) throw new Error("Existing demo collection missing or ambiguous; no creation attempted");
    const col = matches[0];
    if (await getCollectionCount(col.id)!==2) throw new Error("Demo collection must contain exactly two records");
    const stored = (await getSnapshotRecordsPage(col.id,0,2)).sort((a,b)=>a.id.localeCompare(b.id));
    if (stored.length!==2 || stored.some(s=>s.metadata.verificationStatus!=="text_checked_edition_unverified" ||
        s.metadata.documentId!=="lute_regulations_2026_pdf_7")) throw new Error("Unexpected demo source metadata");
    // Compare to the exact historical text and chunk IDs, not merely the name/count.
    const historyDir = path.join(out,"historical");
    fs.mkdirSync(historyDir);
    execFileSync("tar",["-xzf",path.join(ROOT,"historical_raw_json.tar.gz"),"-C",historyDir]);
    const historic = JSON.parse(fs.readFileSync(path.join(historyDir,"rag-answer.json"),"utf8")).result.retrieved;
    const expected = historic.map((s:any)=>({id:s.documentId,text:s.text})).sort((a:any,b:any)=>a.id.localeCompare(b.id));
    const actual = stored.map(s=>({id:s.id,text:s.text}));
    if (JSON.stringify(actual)!==JSON.stringify(expected)) throw new Error("Demo corpus differs from original Table 3.7 sources");
    provenance.collection = {name:col.name,id:col.id,count:2,metadata:col.metadata??null,
      contentSha256:digest(JSON.stringify(actual)), embeddingRecordsSha256:digest(JSON.stringify(stored.map(s=>({id:s.id,embedding:s.embedding}))))};
    provenance.chromaVersion = await readJson("http://127.0.0.1:8000/api/v2/version").catch(()=>null);
    write(path.join(out,"configuration.json"),provenance);
    const { processRagQuery } = await import("../rag/rag.service");
    for (const item of cfg.queries.filter((q:any)=>!selected||q.id===selected)) {
      const request = {query:item.query,collectionId:cfg.collection,topK:2,generationModel:cfg.generationModel,
        evaluationModel:cfg.evaluationModel,includeFaithfulness:true,includeClaimGrounding:true};
      const start = Date.now();
      try {
        // One generation, one context, two scores. Never call RAG separately for each score.
        const result = await processRagQuery(col.id,item.query,request);
        const candidate = result.trust.claimAware;
        const completed = candidate?.status==="completed" && typeof candidate.score==="number";
        const counts = completed ? candidate!.counts : null;
        const row = { id:item.id,query:item.query,answer:result.answer,S0:result.trust.score,
          S1:completed?candidate!.score:null,delta:completed?candidate!.score!-result.trust.score:null,
          claimStatus:candidate?.status??"unavailable",issue:candidate?.issue??null,counts,
          faithfulness:result.trust.faithfulnessScore??null,citationCoverage:result.citationValidation.coverage,
          citationValidity:result.citationValidation.citationValidity,
          citationIssues:result.citationValidation.issues,uncappedScore:candidate?.uncappedScore??null,
          capValue:candidate?.capValue??null,capReasons:candidate?.capReasons??[],
          baselineCap:result.trust.breakdown.capValue??null,durationMs:result.performance.totalMs,
          wallDurationMs:Date.now()-start,status:completed&&result.trust.faithfulnessScore!==undefined?"completed":
            completed?"pair_completed_faithfulness_unavailable":"pair_unavailable" };
        write(path.join(out,item.id+".json"),{recordType:"real-local-pilot-not-expert-gold",
          runAtUtc:new Date(start).toISOString(),provenance,request,response:result,summary:row});
        rows.push(row);
      } catch(error) {
        const failure={id:item.id,query:item.query,status:"technical_error",S0:null,S1:null,
          durationMs:Date.now()-start,issue:error instanceof Error?error.message:String(error)};
        write(path.join(out,item.id+".error.json"),{provenance,request,...failure});
        rows.push(failure);
      }
      console.log(item.id,rows[rows.length-1].status);
    }
  } catch(error) {
    write(path.join(out,"preflight.error.json"),{provenance,status:"technical_error",issue:error instanceof Error?error.message:String(error)});
    console.error("Preflight refused:",error);
    process.exitCode=1;
  }
  write(path.join(out,"summary.json"),{provenance,rows,validPairs:rows.filter(r=>r.S1!==null&&typeof r.S1==="number").length,
    allRequestedMetrics:rows.filter(r=>r.status==="completed").length});
  console.log("Saved:",out);
  if (rows.length!==(selected?1:3)||rows.some(r=>r.status!=="completed")) process.exitCode=1;
}
void main().catch(e=>{console.error(e);process.exitCode=1});
