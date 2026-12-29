import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { renderCertifiedDocument, assertRenderedDocumentArtifact, type DocumentRenderRequest, type DocumentRendererPort } from "../src/application/document-rendering-kernel.js";

const bytes=(value:string)=>new TextEncoder().encode(value);
const hash=(value:Uint8Array)=>createHash("sha256").update(value).digest("hex");
const templateBytes=bytes("synthetic-approved-template");
const request:DocumentRenderRequest={documentId:"doc-synthetic-01",sourceSnapshotSha256:"b".repeat(64),template:{templateId:"TEMPLATE-SYNTH",version:"1.0",effectiveFrom:"2026-01-01T00:00:00.000Z",sha256:hash(templateBytes),bytes:templateBytes,format:"PDF"},data:{title:"Synthetic report"}};
const renderer:DocumentRendererPort={name:"synthetic-renderer",version:"1.0.0",imageDigest:"sha256:"+"c".repeat(64),render:async()=>bytes("%PDF-synthetic-deterministic")};

test("document renderer certifies immutable template, renderer digest and artifact SHA-256",async()=>{
 const artifact=await renderCertifiedDocument({request,renderer,maxOutputBytes:1024});
 assert.equal(artifact.format,"PDF"); assert.equal(artifact.contentType,"application/pdf");
 assert.equal(artifact.sha256,hash(artifact.bytes)); assert.equal(artifact.deterministic,true);
 assert.doesNotThrow(()=>assertRenderedDocumentArtifact(artifact));
});

test("document renderer rejects template checksum drift",async()=>{
 await assert.rejects(()=>renderCertifiedDocument({request:{...request,template:{...request.template,sha256:"d".repeat(64)}},renderer,maxOutputBytes:1024}),/DOCUMENT_TEMPLATE_CHECKSUM_MISMATCH/);
});

test("document renderer rejects nondeterministic output",async()=>{
 let count=0;
 const unstable={...renderer,render:async()=>bytes(`%PDF-${++count}`)};
 await assert.rejects(()=>renderCertifiedDocument({request,renderer:unstable,maxOutputBytes:1024}),/DOCUMENT_RENDER_NONDETERMINISTIC/);
});

test("document renderer rejects empty and oversized output",async()=>{
 const empty={...renderer,render:async()=>new Uint8Array()};
 await assert.rejects(()=>renderCertifiedDocument({request,renderer:empty,maxOutputBytes:1024}),/DOCUMENT_RENDER_OUTPUT_SIZE_INVALID/);
 await assert.rejects(()=>renderCertifiedDocument({request,renderer,maxOutputBytes:4}),/DOCUMENT_RENDER_OUTPUT_SIZE_INVALID/);
});

test("document renderer rejects content that does not match the declared file format",async()=>{
 const invalid={...renderer,render:async()=>bytes("not-a-pdf")};
 await assert.rejects(()=>renderCertifiedDocument({request,renderer:invalid,maxOutputBytes:1024}),/DOCUMENT_RENDER_FORMAT_SIGNATURE_INVALID/);
});

test("document artifact verifier detects post-render byte mutation",async()=>{
 const artifact=await renderCertifiedDocument({request,renderer,maxOutputBytes:1024});
 const altered={...artifact,bytes:bytes("tampered")};
 assert.throws(()=>assertRenderedDocumentArtifact(altered),/DOCUMENT_ARTIFACT_CHECKSUM_MISMATCH/);
});
