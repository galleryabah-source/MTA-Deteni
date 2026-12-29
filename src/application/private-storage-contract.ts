export type StorageClassification = "PRIVATE" | "RESTRICTED";

export type PrivateStorageObject = Readonly<{
  objectId: string;
  storageKey: string;
  classification: StorageClassification;
  contentFingerprint: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}>;

export type PrivateStorageDisposition = "ADMIT" | "REPLAY" | "CONFLICT";

export type PrivateStorageContract = Readonly<{
  putPrivate: (object: PrivateStorageObject) => Promise<PrivateStorageDisposition>;
  getPrivate: (objectId: string) => Promise<PrivateStorageObject | null>;
}>;

const OBJECT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{7,127}$/;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;
const MIME_TYPE_PATTERN = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i;
const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function assertSafeStorageKey(storageKey: string): void {
  if (!storageKey || storageKey.length > 1024) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }
  if (storageKey.startsWith("/") || storageKey.includes("\\\\") || /[\u0000-\u001f\u007f]/.test(storageKey)) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }

  let decoded = storageKey;
  try {
    // Decode repeatedly so double-encoded traversal cannot pass this boundary.
    for (let i = 0; i < 3; i += 1) {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    }
  } catch {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }

  if (decoded.startsWith("/") || decoded.includes("\\\\") || /[\u0000-\u001f\u007f]/.test(decoded)) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }
  const segments = decoded.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("PRIVATE_STORAGE_KEY_TRAVERSAL");
  }
}

export function validatePrivateStorageObject(object: PrivateStorageObject): void {
  if (!object || typeof object !== "object") throw new Error("PRIVATE_STORAGE_OBJECT_INVALID");
  if (typeof object.objectId !== "string" || !OBJECT_ID_PATTERN.test(object.objectId)) {
    throw new Error("PRIVATE_STORAGE_OBJECT_ID_INVALID");
  }
  if (typeof object.storageKey !== "string") throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  assertSafeStorageKey(object.storageKey);
  if (object.classification !== "PRIVATE" && object.classification !== "RESTRICTED") {
    throw new Error("PRIVATE_STORAGE_CLASSIFICATION_INVALID");
  }
  if (typeof object.contentFingerprint !== "string" || !SHA256_PATTERN.test(object.contentFingerprint)) {
    throw new Error("PRIVATE_STORAGE_FINGERPRINT_INVALID");
  }
  if (typeof object.contentType !== "string" || !MIME_TYPE_PATTERN.test(object.contentType)) {
    throw new Error("PRIVATE_STORAGE_CONTENT_TYPE_INVALID");
  }
  if (!Number.isSafeInteger(object.sizeBytes) || object.sizeBytes <= 0) {
    throw new Error("PRIVATE_STORAGE_SIZE_INVALID");
  }
  if (typeof object.createdAt !== "string" || !ISO_TIMESTAMP_PATTERN.test(object.createdAt) || !Number.isFinite(Date.parse(object.createdAt))) {
    throw new Error("PRIVATE_STORAGE_TIMESTAMP_INVALID");
  }
}

export function assertPrivateStorageReplaySafe(existing: PrivateStorageObject, candidate: PrivateStorageObject): void {
  validatePrivateStorageObject(existing);
  validatePrivateStorageObject(candidate);
  if (existing.objectId !== candidate.objectId || existing.storageKey !== candidate.storageKey) {
    throw new Error("PRIVATE_STORAGE_IDENTITY_MISMATCH");
  }
  if (existing.contentFingerprint !== candidate.contentFingerprint) {
    throw new Error("PRIVATE_STORAGE_CONTENT_DRIFT");
  }
}

export function createPrivateStorageObject(input: PrivateStorageObject): PrivateStorageObject {
  validatePrivateStorageObject(input);
  return Object.freeze({ ...input });
}
