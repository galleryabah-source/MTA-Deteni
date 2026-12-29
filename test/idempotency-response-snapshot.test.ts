import test from "node:test";
import assert from "node:assert/strict";
import {
  assertIdempotencyResponseSnapshot,
  createIdempotencyResponseSnapshot,
  replayIdempotencyResponse,
} from "../src/application/idempotency-response-snapshot.js";

const input = {
  statusCode: 201,
  contentType: " Application/JSON ",
  body: { id: "detainee-001", result: { status: "REGISTERED", version: 1 } },
  committedAt: "2026-12-29T04:00:00.000Z",
};

test("response snapshot preserves a canonical body, status and content type", () => {
  const snapshot = createIdempotencyResponseSnapshot(input);
  assert.equal(snapshot.statusCode, 201);
  assert.equal(snapshot.contentType, "application/json");
  assert.equal(snapshot.body.result.status, "REGISTERED");
  assert.equal(snapshot.responseFingerprint.length, 64);
  assert.doesNotThrow(() => assertIdempotencyResponseSnapshot(snapshot));
});

test("replay returns the original response contract without domain re-execution", () => {
  const snapshot = createIdempotencyResponseSnapshot(input);
  const replay = replayIdempotencyResponse(snapshot);
  assert.deepEqual(replay, {
    statusCode: 201,
    contentType: "application/json",
    body: input.body,
    replayed: true,
  });
});

test("canonical response fingerprint is stable across object key order", () => {
  const first = createIdempotencyResponseSnapshot(input);
  const second = createIdempotencyResponseSnapshot({
    ...input,
    body: { result: { version: 1, status: "REGISTERED" }, id: "detainee-001" },
  });
  assert.equal(first.responseFingerprint, second.responseFingerprint);
});

test("response snapshot rejects tampered payload and metadata", () => {
  const snapshot = createIdempotencyResponseSnapshot(input);
  assert.throws(
    () => replayIdempotencyResponse({ ...snapshot, body: { id: "changed" } }),
    /IDEMPOTENCY_RESPONSE_FINGERPRINT_MISMATCH/,
  );
  assert.throws(
    () => createIdempotencyResponseSnapshot({ ...input, statusCode: 99 }),
    /IDEMPOTENCY_RESPONSE_STATUS_INVALID/,
  );
  assert.throws(
    () => createIdempotencyResponseSnapshot({ ...input, committedAt: "not-a-date" }),
    /IDEMPOTENCY_RESPONSE_COMMITTED_AT_INVALID/,
  );
});

test("response snapshot rejects non-JSON values and cycles", () => {
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  assert.throws(
    () => createIdempotencyResponseSnapshot({ ...input, body: cyclic }),
    /IDEMPOTENCY_RESPONSE_CYCLE/,
  );
  assert.throws(
    () => createIdempotencyResponseSnapshot({ ...input, body: { value: undefined } }),
    /IDEMPOTENCY_RESPONSE_VALUE_UNSUPPORTED/,
  );
  assert.throws(
    () => createIdempotencyResponseSnapshot({ ...input, body: { value: Number.NaN } }),
    /IDEMPOTENCY_RESPONSE_NUMBER_INVALID/,
  );
  const sparse = new Array(2);
  assert.throws(
    () => createIdempotencyResponseSnapshot({ ...input, body: { values: sparse } }),
    /IDEMPOTENCY_RESPONSE_VALUE_UNSUPPORTED/,
  );
});
