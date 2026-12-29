import { test } from "node:test";
import assert from "node:assert/strict";
import { DocumentEngineKernel, documentSha256, type DocumentKernelRecord, type DocumentKernelTransaction, type DocumentIdempotencyRecord, type DocumentKernelEvent } from "../src/domain/document-engine/kernel.js";
import type { ActorContext } from "../src/domain/shared/contracts.js";

const actor: ActorContext = { actorId:"actor-a",role:"EDITOR",domain:"KAMTIB",scope:{officeId:"office-a"},correlationId:"corr-a",idempotencyKey:"idem-001" };
const initial: DocumentKernelRecord = { id:"doc-1",documentType:"DAILY_GUARD_REPORT",aggregateId:"report-1",scope:{officeId:"office-a"},state:"DRAFT",revision:0,templateId:"DGRT",templateVersion:"1.0",templateSha256:"a".repeat(64),sourceSnapshotHash:"b".repeat(64),artifactSha256:null,artifactObjectId:null,generatedBy:null,approvedBy:null,finalizedAt:null,updatedAt:"2026-12-30T00:00:00.000Z" };

function fixture(seed: DocumentKernelRecord = initial, verifyPrivateArtifact = true, authorized = true) {
  let document: DocumentKernelRecord | null = seed;
  const idempotency = new Map<string,DocumentIdempotencyRecord>();
  const audits: DocumentKernelEvent[] = [], outbox: DocumentKernelEvent[] = [];
  let serial = 0, transactionCount = 0, canAuthorize = authorized;
  const tx: DocumentKernelTransaction = {
    getDocument: async id => document?.id === id ? document : null,
    saveDocument: async value => { document=value; },
    getIdempotency: async key => idempotency.get(key) ?? null,
    saveIdempotency: async value => { idempotency.set(value.key,value); },
    appendAudit: async event => { audits.push(event); },
    enqueueOutbox: async event => { outbox.push(event); },
    nextId: () => `event-${++serial}`,
  };
  const kernel = new DocumentEngineKernel({ transaction: async work => { transactionCount++; return work(tx); }, authorize: async () => canAuthorize, now: () => "2026-12-30T01:00:00.000Z", validateForGeneration: async () => {}, verifyPrivateArtifact: async () => verifyPrivateArtifact });
  return { kernel, get document(){return document;}, audits, outbox, setAuthorized(value:boolean){canAuthorize=value;}, get transactionCount(){return transactionCount;} };
}
const command = (type:"VALIDATE"|"GENERATE"|"SUBMIT_REVIEW"|"APPROVE"|"FINALIZE",expectedRevision:number,payload:Readonly<Record<string,unknown>>={}) => ({commandId:`cmd-${type}`,documentId:"doc-1",type,expectedRevision,payload});

test("document kernel executes lifecycle and commits audit/outbox with each transition", async()=>{
 const f=fixture();
 let d=await f.kernel.execute(actor,command("VALIDATE",0));
 assert.equal(d.state,"READY_FOR_GENERATION");
 d=await f.kernel.execute({...actor,idempotencyKey:"idem-002"},command("GENERATE",1,{artifactSha256:"c".repeat(64),artifactObjectId:"private-object-1"}));
 assert.equal(d.state,"GENERATED"); assert.equal(d.artifactSha256,"c".repeat(64));
 d=await f.kernel.execute({...actor,idempotencyKey:"idem-003"},command("SUBMIT_REVIEW",2));
 d=await f.kernel.execute({...actor,actorId:"reviewer-b",role:"REVIEWER",idempotencyKey:"idem-004"},command("APPROVE",3));
 d=await f.kernel.execute({...actor,actorId:"issuer-c",role:"OWNER",idempotencyKey:"idem-005"},command("FINALIZE",4));
 assert.equal(d.state,"FINAL"); assert.equal(f.audits.length,5); assert.equal(f.outbox.length,5);
});

test("document kernel returns exact idempotent replay without duplicate audit/outbox",async()=>{
 const f=fixture(); const cmd=command("VALIDATE",0);
 const first=await f.kernel.execute(actor,cmd), replay=await f.kernel.execute(actor,cmd);
 assert.deepEqual(replay,first); assert.equal(f.audits.length,1); assert.equal(f.outbox.length,1);
});

test("document kernel re-authorizes exact idempotent replay",async()=>{
 const f=fixture();
 const cmd=command("VALIDATE",0);
 const first=await f.kernel.execute(actor,cmd);
 f.setAuthorized(false);
 await assert.rejects(()=>f.kernel.execute(actor,cmd),{code:"FORBIDDEN_SCOPE"});
 assert.equal(f.audits.length,1);
 assert.equal(first.state,"READY_FOR_GENERATION");
});

test("document kernel rejects idempotency key reuse with changed payload",async()=>{
 const f=fixture(); await f.kernel.execute(actor,command("VALIDATE",0));
 await assert.rejects(()=>f.kernel.execute(actor,command("VALIDATE",1,{different:true})),{code:"CONFLICT"});
});

test("document kernel rejects stale revisions and illegal transitions",async()=>{
 const f=fixture(); await f.kernel.execute(actor,command("VALIDATE",0));
 await assert.rejects(()=>f.kernel.execute({...actor,idempotencyKey:"idem-2"},command("GENERATE",0,{artifactSha256:"c".repeat(64),artifactObjectId:"obj"})),{code:"STALE_STATE"});
 await assert.rejects(()=>f.kernel.execute({...actor,idempotencyKey:"idem-3"},command("FINALIZE",1)),{code:"INVALID_STATE"});
});

test("document kernel enforces segregation of duties and artifact integrity inputs",async()=>{
 const f=fixture(); await f.kernel.execute(actor,command("VALIDATE",0));
 await assert.rejects(()=>f.kernel.execute({...actor,idempotencyKey:"idem-2"},command("GENERATE",1,{artifactSha256:"bad",artifactObjectId:"obj"})),{code:"VALIDATION_FAILED"});
 await f.kernel.execute({...actor,idempotencyKey:"idem-3"},command("GENERATE",1,{artifactSha256:"c".repeat(64),artifactObjectId:"obj"}));
 await f.kernel.execute({...actor,idempotencyKey:"idem-4"},command("SUBMIT_REVIEW",2));
 await assert.rejects(()=>f.kernel.execute({...actor,idempotencyKey:"idem-5"},command("APPROVE",3)),{code:"FORBIDDEN_SCOPE"});
});


test("document kernel blocks generation when private storage verification fails",async()=>{
 const f=fixture(initial,false);
 await f.kernel.execute(actor,command("VALIDATE",0));
 await assert.rejects(()=>f.kernel.execute({...actor,idempotencyKey:"verify-fail"},command("GENERATE",1,{artifactSha256:"c".repeat(64),artifactObjectId:"missing"})),{code:"INTEGRITY_FAILURE"});
 assert.equal(f.document?.state,"READY_FOR_GENERATION");
 assert.equal(f.audits.length,1);
});

test("document SHA-256 is stable and canonical across object key order",()=>{
 assert.equal(documentSha256({b:2,a:1}),documentSha256({a:1,b:2}));
 assert.equal(documentSha256("abc").length,64);
});
