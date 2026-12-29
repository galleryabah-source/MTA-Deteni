import { createHash } from "node:crypto";

export const IDEMPOTENCY_RESPONSE_SCHEMA_VERSION = 1 as const;

export type IdempotencyResponseSnapshot<TBody = unknown> = Readonly<{
  schemaVersion: typeof IDEMPOTENCY_RESPONSE_SCHEMA_VERSION;
  statusCode: number;
  contentType: string;
  body: TBody;
  responseFingerprint: string;
  committedAt: string;
}>;

function canonicalJson(value: unknown, seen: Set<object>): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("IDEMPOTENCY_RESPONSE_NUMBER_INVALID");
    const serialized = JSON.stringify(value);
    if (typeof serialized !== "string") throw new Error("IDEMPOTENCY_RESPONSE_VALUE_UNSUPPORTED");
    return serialized;
  }
  if (typeof value !== "object") throw new Error("IDEMPOTENCY_RESPONSE_VALUE_UNSUPPORTED");
  if (seen.has(value)) throw new Error("IDEMPOTENCY_RESPONSE_CYCLE");
  seen.add(value);
  try {
    if (Array.isArray(value)) return `[${Array.from(value, (item) => canonicalJson(item, seen)).join(",")}]`;
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) throw new Error("IDEMPOTENCY_RESPONSE_OBJECT_UNSUPPORTED");
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key], seen)}`).join(",")}}`;
  } finally {
    seen.delete(value);
  }
}

function fingerprint(statusCode: number, contentType: string, body: unknown, committedAt: string): string {
  const canonical = canonicalJson({ schemaVersion: IDEMPOTENCY_RESPONSE_SCHEMA_VERSION, statusCode, contentType, body, committedAt }, new Set());
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function createIdempotencyResponseSnapshot<TBody>(input: Readonly<{
  statusCode: number;
  contentType: string;
  body: TBody;
  committedAt: string;
}>): IdempotencyResponseSnapshot<TBody> {
  if (!Number.isInteger(input.statusCode) || input.statusCode < 100 || input.statusCode > 599) {
    throw new Error("IDEMPOTENCY_RESPONSE_STATUS_INVALID");
  }
  const contentType = input.contentType.trim().toLowerCase();
  if (!contentType) throw new Error("IDEMPOTENCY_RESPONSE_CONTENT_TYPE_REQUIRED");
  const committedAt = input.committedAt.trim();
  if (!committedAt || !Number.isFinite(Date.parse(committedAt))) throw new Error("IDEMPOTENCY_RESPONSE_COMMITTED_AT_INVALID");
  const body = JSON.parse(canonicalJson(input.body, new Set())) as TBody;
  const responseFingerprint = fingerprint(input.statusCode, contentType, body, committedAt);
  return Object.freeze({
    schemaVersion: IDEMPOTENCY_RESPONSE_SCHEMA_VERSION,
    statusCode: input.statusCode,
    contentType,
    body,
    responseFingerprint,
    committedAt,
  });
}

export function assertIdempotencyResponseSnapshot<TBody>(
  snapshot: IdempotencyResponseSnapshot<TBody>,
): void {
  if (snapshot.schemaVersion !== IDEMPOTENCY_RESPONSE_SCHEMA_VERSION) {
    throw new Error("IDEMPOTENCY_RESPONSE_SCHEMA_UNSUPPORTED");
  }
  if (!Number.isInteger(snapshot.statusCode) || snapshot.statusCode < 100 || snapshot.statusCode > 599) {
    throw new Error("IDEMPOTENCY_RESPONSE_STATUS_INVALID");
  }
  if (!snapshot.contentType.trim() || !snapshot.committedAt.trim()) {
    throw new Error("IDEMPOTENCY_RESPONSE_METADATA_REQUIRED");
  }
  const expected = fingerprint(snapshot.statusCode, snapshot.contentType, snapshot.body, snapshot.committedAt);
  if (expected !== snapshot.responseFingerprint) throw new Error("IDEMPOTENCY_RESPONSE_FINGERPRINT_MISMATCH");
}

export function replayIdempotencyResponse<TBody>(
  snapshot: IdempotencyResponseSnapshot<TBody>,
): Readonly<{ statusCode: number; contentType: string; body: TBody; replayed: true }> {
  assertIdempotencyResponseSnapshot(snapshot);
  return Object.freeze({
    statusCode: snapshot.statusCode,
    contentType: snapshot.contentType,
    body: snapshot.body,
    replayed: true as const,
  });
}
