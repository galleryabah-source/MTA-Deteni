import test from "node:test";
import assert from "node:assert/strict";
import { createPrivateStorageObject, assertPrivateStorageReplaySafe } from "../src/application/private-storage-contract.ts";

const base = {
  objectId:"OBJ-SYN-001",
  storageKey:"private/synthetic/OBJ-SYN-001.pdf",
  classification:"PRIVATE" as const,
  contentFingerprint:"a".repeat(64),
  contentType:"application/pdf",
  sizeBytes:128,
  createdAt:"2026-09-26T00:00:00.000Z",
};

test("private storage admits a valid immutable object",()=>{
  const object=createPrivateStorageObject(base);
  assert.equal(Object.isFrozen(object),true);
  assert.equal(object.classification,"PRIVATE");
});

test("private storage rejects invalid classification, identity, and size",()=>{
  assert.throws(()=>createPrivateStorageObject({...base,classification:"PUBLIC" as never}),/PRIVATE_STORAGE_CLASSIFICATION_INVALID/);
  assert.throws(()=>createPrivateStorageObject({...base,objectId:"bad id"}),/PRIVATE_STORAGE_OBJECT_ID_INVALID/);
  assert.throws(()=>createPrivateStorageObject({...base,sizeBytes:-1}),/PRIVATE_STORAGE_SIZE_INVALID/);
  assert.throws(()=>createPrivateStorageObject({...base,sizeBytes:0}),/PRIVATE_STORAGE_SIZE_INVALID/);
});

test("private storage rejects traversal, absolute, and malformed keys",()=>{
  for (const storageKey of ["../secret.pdf","private/../secret.pdf","private/%2e%2e/secret.pdf","private/%252e%252e/secret.pdf","/private/object.pdf","private\\\\object.pdf","private//object.pdf"]) {
    assert.throws(()=>createPrivateStorageObject({...base,storageKey}),/PRIVATE_STORAGE_KEY_/);
  }
});

test("private storage validates checksum, MIME type, and timestamp",()=>{
  assert.throws(()=>createPrivateStorageObject({...base,contentFingerprint:"sha256-synthetic"}),/PRIVATE_STORAGE_FINGERPRINT_INVALID/);
  assert.throws(()=>createPrivateStorageObject({...base,contentType:"application/pdf;admin=true"}),/PRIVATE_STORAGE_CONTENT_TYPE_INVALID/);
  assert.throws(()=>createPrivateStorageObject({...base,createdAt:"not-a-date"}),/PRIVATE_STORAGE_TIMESTAMP_INVALID/);
});

test("private storage replay requires identical object identity and content",()=>{
  const existing=createPrivateStorageObject(base);
  assert.doesNotThrow(()=>assertPrivateStorageReplaySafe(existing,{...base}));
  assert.throws(()=>assertPrivateStorageReplaySafe(existing,{...base,storageKey:"private/other-object.pdf"}),/PRIVATE_STORAGE_IDENTITY_MISMATCH/);
  assert.throws(()=>assertPrivateStorageReplaySafe(existing,{...base,contentFingerprint:"b".repeat(64)}),/PRIVATE_STORAGE_CONTENT_DRIFT/);
  assert.throws(()=>assertPrivateStorageReplaySafe(existing,{...base,storageKey:"private/../escape.pdf"}),/PRIVATE_STORAGE_KEY_TRAVERSAL/);
});
