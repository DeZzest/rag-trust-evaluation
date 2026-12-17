import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";
import { prepareAnnotationQueue } from "./annotation.queue";
import { auditCorpusReadiness } from "./corpus.readiness";
import { buildAdjudicatedGold } from "./annotation.review";
import { calculateInterAnnotatorAgreement } from "./annotation.agreement";
import { buildBenchmarkReport } from "./benchmark.report";
import { validateGoldBenchmark } from "./benchmark.gold";
const hash=(s:string)=>crypto.createHash("sha256").update(s,"utf8").digest("hex");
const read=(p:string)=>JSON.parse(fs.readFileSync(p,"utf8"));
const save=(p:string,d:unknown)=>fs.writeFileSync(p,JSON.stringify(d,null,2)+"\n",{encoding:"utf8",flag:"wx"});
function main(){
  const [cmd,a,b,c,d,e]=process.argv.slice(2);
  if(cmd==="prepare"){
    // Verify the real snapshot, not merely the presence of a tag.
    if(path.basename(a)!=="ingested_corpus.jsonl") throw Error("Expected verified snapshot ingested_corpus.jsonl");
    const verified=JSON.parse(execFileSync("python",["scripts/verify_reviewed_snapshot.py","--snapshot-dir",path.dirname(a)],{encoding:"utf8"}));
    const raw=fs.readFileSync(a,"utf8"), draft=read(b), queries=fs.readFileSync("data/benchmark/pilot-eval-queries.json","utf8");
    if(verified.valid!==true||verified.ingestedSha256!==hash(raw)) throw Error("Snapshot bytes changed after verification");
    const sourceRows=raw.trim().split(/\r?\n/).map(line=>JSON.parse(line));
    const pageCounts:Record<string,number>={lute_regulations_2026_pdf_7:2,lute_regulations_2026_pdf_11:9,lute_regulations_2026_pdf_17:17};
    // Out-of-scope claims require complete coverage of the selected 3 PDFs.
    // Do not silently turn an excluded/omitted page into evidence of absence.
    for(const [doc,n] of Object.entries(pageCounts)){
      const pages=new Set(sourceRows.filter(r=>r.metadata.documentId===doc).map(r=>r.metadata.pageNumber));
      if(pages.size!==n||Array.from({length:n},(_,i)=>i+1).some(p=>!pages.has(p))) throw Error("Missing reviewed page in "+doc);
    }
    if(sourceRows.some(r=>!Object.prototype.hasOwnProperty.call(pageCounts,r.metadata.documentId))) throw Error("Unexpected source outside frozen three-PDF selection");
    if(draft.status!=="human_frozen_for_independent_rating") throw Error("Freeze claims/source selection manually first; draft is not gold");
    const queue=prepareAnnotationQueue(raw,queries,1000);
    if(queue.corpusSnapshotId!==verified.corpusSnapshotId) throw Error("Queue snapshot mismatch");
    const report=auditCorpusReadiness(raw,queue);
    if(queue.cases.length!==29||report.queue.casesWithoutCandidates||report.queue.missingDocumentReferences) throw Error("29 complete source pools required");
    if(raw.trim().split(/\r?\n/).some(line=>{const md=JSON.parse(line).metadata;return !md.corpusSnapshotId||md.reviewStatus!=="approved"||!md.documentVersion||!md.pageNumber;})) throw Error("Reviewed snapshot rows required");
    const cases=queue.cases.map(q=>{
      const p=draft.cases.find((x:any)=>x.id===q.id);
      if(!p||p.query!==q.query||!p.claims?.length||!p.claims.every((x:any)=>typeof x.text==="string"&&x.text.trim())) throw Error("Frozen claim mismatch "+q.id);
      // Ensure the cap/dedup cannot silently drop evidence in this pilot.
      const expectedRows=sourceRows.filter(r=>q.expectedDocumentIds.includes(r.metadata.documentId));
      if(q.candidateSources.length!==expectedRows.length) throw Error("Incomplete source pool "+q.id);
      const sources=q.candidateSources.map(s=>({sourceId:s.id,documentId:s.documentId,pageNumber:s.pageNumber??null,documentVersion:s.documentVersion??null,text:s.text}));
      return {id:q.id,query:q.query,split:p.split,sourceVersions:sources.map(s=>({sourceId:s.sourceId,documentVersion:s.documentVersion,verificationNote:null})),sources,
        claims:p.claims.map((x:any)=>({id:x.id,text:x.text,verdict:null}))};
    });
    fs.mkdirSync(c,{recursive:true});
    save(path.join(c,"queue.json"),queue);save(path.join(c,"readiness.json"),report);
    const frozen={datasetId:"lute-pilot-29-dec17",originDatasetId:queue.originDatasetId,queriesSha256:queue.queriesSha256,corpusSnapshotId:queue.corpusSnapshotId,cases};
    const frozenHash=hash(JSON.stringify(frozen));
    save(path.join(c,"frozen.json"),{...frozen,frozenHash});
    for(const slot of ["A","B"]) save(path.join(c,"rater-"+slot+".json"),{frozenHash,annotatorId:null,cases:cases.map(x=>({id:x.id,claims:x.claims.map((y:any)=>({id:y.id,verdict:null}))}))});
    save(path.join(c,"adjudication.json"),{frozenHash,adjudicatorId:null,cases:cases.map(x=>({id:x.id,sourceVersions:x.sourceVersions,claims:x.claims.map((y:any)=>({id:y.id,verdict:null,rationale:null}))}))});
    console.log("29 frozen cases; independent blanks written. No labels generated.");
  } else if(cmd==="agreement"||cmd==="gold"){
    const frozen=read(path.join(a,"frozen.json")), queue=read(path.join(a,"queue.json"));
    const {frozenHash,...body}=frozen;if(hash(JSON.stringify(body))!==frozenHash)throw Error("Frozen material modified");
    const A=read(b),B=read(c);
    if(A.frozenHash!==frozenHash||B.frozenHash!==frozenHash||typeof A.annotatorId!=="string"||!A.annotatorId.trim()||typeof B.annotatorId!=="string"||!B.annotatorId.trim()||A.annotatorId===B.annotatorId)throw Error("Two independent IDs and identical frozen hash required");
    const allowed=["supported","contradicted","unsupported","uncertain"];
    const decisions=(r:any,caseId:string,claimId:string)=>{
      const cs=r.cases.filter((x:any)=>x.id===caseId);if(cs.length!==1)throw Error("Missing/duplicate case "+caseId);
      const cl=cs[0].claims.filter((x:any)=>x.id===claimId);
      if(cl.length!==1||!allowed.includes(cl[0].verdict))throw Error("Missing/invalid verdict "+caseId+"/"+claimId);
      const x=cl[0];return {annotatorId:r.annotatorId,verdict:x.verdict,...(x.sourceId!==undefined?{sourceId:x.sourceId}:{}),...(x.evidenceQuote!==undefined?{evidenceQuote:x.evidenceQuote}:{})};
    };
    const votes=frozen.cases.flatMap((x:any)=>x.claims.map((y:any)=>({first:decisions(A,x.id,y.id).verdict,second:decisions(B,x.id,y.id).verdict})));
    if(cmd==="agreement"){save(d,{frozenHash,...calculateInterAnnotatorAgreement(votes)});return;}
    const adj=read(d);if(adj.frozenHash!==frozenHash)throw Error("Adjudication frozen hash mismatch");
    const review={schemaVersion:"annotation-review/1",datasetId:frozen.datasetId,originDatasetId:frozen.originDatasetId,corpusSnapshotId:frozen.corpusSnapshotId,queriesSha256:frozen.queriesSha256,
      annotatorIds:[A.annotatorId,B.annotatorId],adjudicatorId:adj.adjudicatorId,cases:frozen.cases.map((x:any)=>{
        const z=adj.cases.find((y:any)=>y.id===x.id);if(!z)throw Error("Missing adjudication");
        return {id:x.id,split:x.split,sourceVersions:z.sourceVersions,claims:x.claims.map((y:any)=>{
          const v=z.claims.find((k:any)=>k.id===y.id);if(!v)throw Error("Missing adjudicated claim");
          const {id,...adjudication}=v;
          return {id:y.id,text:y.text,reviews:[decisions(A,x.id,y.id),decisions(B,x.id,y.id)],adjudication};
        })};
      })};
    const result=buildAdjudicatedGold(queue,review);
    save(e,result.gold);save(e+".agreement.json",result.agreement);save(e+".review.json",review);
    save(e+".predictions.template.json",{
      schemaVersion:"claim-predictions/1",datasetId:result.gold.datasetId,corpusSnapshotId:result.gold.corpusSnapshotId,
      runId:"",methodId:"",modelId:"",evaluationMode:"gold_claim_classification",configuration:{},
      predictions:result.gold.cases.flatMap(x=>x.claims.map(y=>({caseId:x.id,claimId:y.id,verdict:null,issue:"not_run"})))
    });
  } else if(cmd==="score"){
    const gold=validateGoldBenchmark(read(a)),batch=read(b);
    if(batch.schemaVersion!=="claim-predictions/1"||batch.datasetId!==gold.datasetId||batch.corpusSnapshotId!==gold.corpusSnapshotId||
      !["gold_claim_classification","aligned_rag_claims"].includes(batch.evaluationMode)||
      ![batch.runId,batch.methodId,batch.modelId].every(x=>typeof x==="string"&&x.trim())||
      !batch.configuration||typeof batch.configuration!=="object"||Array.isArray(batch.configuration)||!Object.keys(batch.configuration).length||
      !Array.isArray(batch.predictions))throw Error("Prediction identity/configuration mismatch");
    const expected=new Set(gold.cases.flatMap(x=>x.claims.map(y=>JSON.stringify([x.id,y.id]))));
    const found=new Map<string,any>();
    for(const p of batch.predictions){const key=JSON.stringify([p.caseId,p.claimId]);if(!expected.has(key)||found.has(key))throw Error("Unknown/duplicate prediction");found.set(key,p);}
    const missing=[...expected].filter(k=>!found.has(k)||found.get(k).verdict===null).map(k=>({key:JSON.parse(k),issue:found.get(k)?.issue??"missing_prediction"}));
    const valid=[...found.values()].filter(p=>p.verdict!==null);
    const validKeys=new Set(valid.map(p=>JSON.stringify([p.caseId,p.claimId])));
    const subset={...gold,cases:gold.cases.map(x=>({...x,claims:x.claims.filter(y=>validKeys.has(JSON.stringify([x.id,y.id])))})).filter(x=>x.claims.length)};
    const scored=valid.length?buildBenchmarkReport(subset,{...batch,predictions:valid}):null;
    save(c,{totalExpected:expected.size,available:valid.length,unavailable:missing.length,coverage:valid.length/expected.size,missing,availableOnly:scored,note:"Metrics conditional on available predictions; missing outputs never imputed."});
  }else throw Error("prepare JSONL FROZEN_CLAIMS OUTPUTDIR | agreement DIR A B OUT | gold DIR A B ADJ GOLD | score GOLD PREDICTIONS OUT");
}
if(require.main===module) main();
