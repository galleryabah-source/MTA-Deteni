import { createHash } from "node:crypto";

export const CANONICAL_IDEMPOTENCY_IDENTITY_VERSION = "MTA-IDEM-V1" as const;

export type CanonicalIdempotencyIdentityInput = Readonly<{
  principalId: string;
  canonicalScopeId: string;
  commandType: string;
  aggregateType: string;
  aggregateId: string;
  idempotencyKey: string;
  request: Readonly<Record<string, unknown>>;
}>;

export type CanonicalIdempotencyIdentity = Readonly<{
  version: typeof CANONICAL_IDEMPOTENCY_IDENTITY_VERSION;
  principalId: string;
  canonicalScopeId: string;
  commandType: string;
  aggregateType: string;
  aggregateId: string;
  idempotencyKey: string;
  requestCanonicalJson: string;
  requestHash: string;
  identityHash: string;
}>;

function required(value: string, code: string): string {
  if (typeof value !== "string") throw new Error(code);
  const normalized = value.trim();
  if (!normalized) throw new Error(code);
  return normalized;
}

function canonicalize(value: unknown, seen: Set<object>): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean" || typeof value === "number") {
    if (typeof value === "number" && !Number.isFinite(value)) throw new Error("IDEMPOTENCY_REQUEST_NUMBER_INVALID");
    const serialized = JSON.stringify(value);
    if (typeof serialized !== "string") throw new Error("IDEMPOTENCY_REQUEST_VALUE_UNSUPPORTED");
    return serialized;
  }
  if (typeof value !== "object") {
    throw new Error("IDEMPOTENCY_REQUEST_VALUE_UNSUPPORTED");
  }
  if (seen.has(value)) throw new Error("IDEMPOTENCY_REQUEST_CYCLE");
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      return `[${Array.from(value, (item) => canonicalize(item, seen)).join(",")}]`;
    }
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error("IDEMPOTENCY_REQUEST_OBJECT_UNSUPPORTED");
    }
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalize(record[key], seen)}`).join(",")}}`;
  } finally {
    seen.delete(value);
  }
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * Creates a deterministic, actor- and scope-bound identity for a critical mutation.
 * The request object must contain JSON-safe values; object keys are sorted while
 * array order is preserved. This is a pure contract helper, not a durable claim.
 */
export function createCanonicalIdempotencyIdentity(
  input: CanonicalIdempotencyIdentityInput,
): CanonicalIdempotencyIdentity {
  const principalId = required(input.principalId, "IDEMPOTENCY_PRINCIPAL_REQUIRED");
  const canonicalScopeId = required(input.canonicalScopeId, "IDEMPOTENCY_SCOPE_REQUIRED");
  const commandType = required(input.commandType, "IDEMPOTENCY_COMMAND_REQUIRED").toUpperCase();
  const aggregateType = required(input.aggregateType, "IDEMPOTENCY_AGGREGATE_TYPE_REQUIRED").toUpperCase();
  const aggregateId = required(input.aggregateId, "IDEMPOTENCY_AGGREGATE_ID_REQUIRED");
  const idempotencyKey = required(input.idempotencyKey, "IDEMPOTENCY_KEY_REQUIRED");
  if (!input.request || typeof input.request !== "object" || Array.isArray(input.request)) {
    throw new Error("IDEMPOTENCY_REQUEST_OBJECT_REQUIRED");
  }

  const requestCanonicalJson = canonicalize(input.request, new Set());
  const requestHash = sha256(requestCanonicalJson);
  const identityEnvelope = JSON.stringify([
    CANONICAL_IDEMPOTENCY_IDENTITY_VERSION,
    principalId,
    canonicalScopeId,
    commandType,
    aggregateType,
    aggregateId,
    idempotencyKey,
    requestHash,
  ]);

  return Object.freeze({
    version: CANONICAL_IDEMPOTENCY_IDENTITY_VERSION,
    principalId,
    canonicalScopeId,
    commandType,
    aggregateType,
    aggregateId,
    idempotencyKey,
    requestCanonicalJson,
    requestHash,
    identityHash: sha256(identityEnvelope),
  });
}
