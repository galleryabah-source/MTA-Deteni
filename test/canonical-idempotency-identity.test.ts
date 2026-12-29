import test from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_IDEMPOTENCY_IDENTITY_VERSION,
  createCanonicalIdempotencyIdentity,
} from "../src/application/canonical-idempotency-identity.js";

const base = {
  principalId: "actor-001",
  canonicalScopeId: "scope-001",
  commandType: " detainee_register ",
  aggregateType: "detainee",
  aggregateId: "detainee-001",
  idempotencyKey: "idem-0001",
  request: { name: "A", nationality: "ID", metadata: { z: 1, a: true } },
} as const;

test("canonical idempotency identity is deterministic across object key order", () => {
  const first = createCanonicalIdempotencyIdentity(base);
  const second = createCanonicalIdempotencyIdentity({
    ...base,
    request: { metadata: { a: true, z: 1 }, nationality: "ID", name: "A" },
  });

  assert.equal(first.version, CANONICAL_IDEMPOTENCY_IDENTITY_VERSION);
  assert.equal(first.commandType, "DETAINEE_REGISTER");
  assert.equal(first.requestCanonicalJson, second.requestCanonicalJson);
  assert.equal(first.requestHash, second.requestHash);
  assert.equal(first.identityHash, second.identityHash);
});

test("identity digest is bound to principal, scope, command, aggregate and key", () => {
  const baseline = createCanonicalIdempotencyIdentity(base);
  const variants = [
    { ...base, principalId: "actor-002" },
    { ...base, canonicalScopeId: "scope-002" },
    { ...base, commandType: "DETAINEE_ARCHIVE" },
    { ...base, aggregateType: "PLACEMENT" },
    { ...base, aggregateId: "detainee-002" },
    { ...base, idempotencyKey: "idem-0002" },
  ];

  for (const variant of variants) {
    assert.notEqual(createCanonicalIdempotencyIdentity(variant).identityHash, baseline.identityHash);
  }
});

test("request hash preserves array order but normalizes nested object key order", () => {
  const first = createCanonicalIdempotencyIdentity({ ...base, request: { values: [1, 2], nested: { b: 2, a: 1 } } });
  const reorderedObjects = createCanonicalIdempotencyIdentity({ ...base, request: { nested: { a: 1, b: 2 }, values: [1, 2] } });
  const reorderedArray = createCanonicalIdempotencyIdentity({ ...base, request: { values: [2, 1], nested: { a: 1, b: 2 } } });

  assert.equal(first.requestHash, reorderedObjects.requestHash);
  assert.notEqual(first.requestHash, reorderedArray.requestHash);
});

test("canonical identity rejects missing identity fields and non-object requests", () => {
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, principalId: " " }), /IDEMPOTENCY_PRINCIPAL_REQUIRED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, canonicalScopeId: "" }), /IDEMPOTENCY_SCOPE_REQUIRED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, commandType: "" }), /IDEMPOTENCY_COMMAND_REQUIRED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, aggregateId: "" }), /IDEMPOTENCY_AGGREGATE_ID_REQUIRED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, idempotencyKey: "" }), /IDEMPOTENCY_KEY_REQUIRED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, request: [] as unknown as Record<string, unknown> }), /IDEMPOTENCY_REQUEST_OBJECT_REQUIRED/);
});

test("canonical request serialization rejects cycles and non-JSON values", () => {
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, request: cyclic }), /IDEMPOTENCY_REQUEST_CYCLE/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, request: { missing: undefined } }), /IDEMPOTENCY_REQUEST_VALUE_UNSUPPORTED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, request: { amount: Number.NaN } }), /IDEMPOTENCY_REQUEST_NUMBER_INVALID/);
  const sparse = new Array(2);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, request: { values: sparse } }), /IDEMPOTENCY_REQUEST_VALUE_UNSUPPORTED/);
  assert.throws(() => createCanonicalIdempotencyIdentity({ ...base, request: { createdAt: new Date() } }), /IDEMPOTENCY_REQUEST_OBJECT_UNSUPPORTED/);
});
