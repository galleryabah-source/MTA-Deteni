import { createHash } from "node:crypto";
import type { ActorContext } from "../shared/contracts.js";
import { DomainError } from "../shared/errors.js";

export const DOCUMENT_STATES = [
  "DRAFT", "READY_FOR_GENERATION", "GENERATED", "REVIEW",
  "REVISION_REQUIRED", "APPROVED", "FINAL", "ARCHIVED",
] as const;
export type DocumentState = (typeof DOCUMENT_STATES)[number];
export type DocumentCommandType =
  | "VALIDATE" | "GENERATE" | "SUBMIT_REVIEW" | "REQUEST_REVISION"
  | "REVISE" | "APPROVE" | "FINALIZE" | "ARCHIVE";

export type DocumentKernelRecord = Readonly<{
  id: string;
  documentType: "TEMPORARY_EXIT_LETTER" | "ESCORT_ASSIGNMENT_LETTER" | "DAILY_GUARD_REPORT";
  aggregateId: string;
  scope: Readonly<Record<string, string>>;
  state: DocumentState;
  revision: number;
  templateId: string;
  templateVersion: string;
  templateSha256: string;
  sourceSnapshotHash: string;
  artifactSha256: string | null;
  artifactObjectId: string | null;
  generatedBy: string | null;
  approvedBy: string | null;
  finalizedAt: string | null;
  updatedAt: string;
}>;

export type DocumentKernelCommand = Readonly<{
  commandId: string;
  documentId: string;
  type: DocumentCommandType;
  expectedRevision: number;
  payload: Readonly<Record<string, unknown>>;
}>;

export type DocumentKernelEvent = Readonly<{
  id: string;
  documentId: string;
  commandId: string;
  eventType: string;
  actorId: string;
  correlationId: string;
  occurredAt: string;
  revision: number;
  payloadHash: string;
}>;

export type DocumentIdempotencyRecord = Readonly<{
  key: string;
  actorId: string;
  commandId: string;
  requestHash: string;
  response: DocumentKernelRecord;
}>;

export type DocumentKernelTransaction = Readonly<{
  getDocument: (id: string) => Promise<DocumentKernelRecord | null>;
  saveDocument: (document: DocumentKernelRecord) => Promise<void>;
  getIdempotency: (key: string) => Promise<DocumentIdempotencyRecord | null>;
  saveIdempotency: (record: DocumentIdempotencyRecord) => Promise<void>;
  appendAudit: (event: DocumentKernelEvent) => Promise<void>;
  enqueueOutbox: (event: DocumentKernelEvent) => Promise<void>;
  nextId: () => string;
}>;

export type DocumentKernelPorts = Readonly<{
  transaction: <T>(work: (tx: DocumentKernelTransaction) => Promise<T>) => Promise<T>;
  authorize: (actor: ActorContext, document: DocumentKernelRecord, command: DocumentCommandType) => Promise<boolean>;
  now: () => string;
  validateForGeneration: (actor: ActorContext, document: DocumentKernelRecord, payload: Readonly<Record<string, unknown>>) => Promise<void>;
  verifyPrivateArtifact: (objectId: string, expectedSha256: string, document: DocumentKernelRecord) => Promise<boolean>;
}>;

const transitions: Readonly<Record<DocumentCommandType, Readonly<{ from: readonly DocumentState[]; to: DocumentState }>>> = Object.freeze({
  VALIDATE: { from: ["DRAFT", "REVISION_REQUIRED"], to: "READY_FOR_GENERATION" },
  GENERATE: { from: ["READY_FOR_GENERATION"], to: "GENERATED" },
  SUBMIT_REVIEW: { from: ["GENERATED"], to: "REVIEW" },
  REQUEST_REVISION: { from: ["REVIEW"], to: "REVISION_REQUIRED" },
  REVISE: { from: ["REVISION_REQUIRED"], to: "DRAFT" },
  APPROVE: { from: ["REVIEW"], to: "APPROVED" },
  FINALIZE: { from: ["APPROVED"], to: "FINAL" },
  ARCHIVE: { from: ["FINAL"], to: "ARCHIVED" },
});

function stable(value: unknown): string {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  return "{" + Object.keys(value as Record<string, unknown>).sort()
    .map((key) => JSON.stringify(key) + ":" + stable((value as Record<string, unknown>)[key])).join(",") + "}";
}

export function documentSha256(value: string | unknown): string {
  return createHash("sha256").update(typeof value === "string" ? value : stable(value)).digest("hex");
}

export function documentIdempotencyIdentity(actorId: string, key: string): string {
  if (!actorId.trim() || !key.trim()) throw new DomainError("VALIDATION_FAILED", "Actor and idempotency key are required.");
  return documentSha256({ actorId, key });
}

function assertDocument(document: DocumentKernelRecord): void {
  if (!document.id.trim() || !document.aggregateId.trim() || !document.templateId.trim() || !document.templateVersion.trim()) {
    throw new DomainError("INTEGRITY_FAILURE", "Document identity and template binding are incomplete.");
  }
  if (!/^[a-f0-9]{64}$/.test(document.templateSha256) || !/^[a-f0-9]{64}$/.test(document.sourceSnapshotHash)) {
    throw new DomainError("INTEGRITY_FAILURE", "Document template/source snapshot SHA-256 binding is invalid.");
  }
  if (!Number.isSafeInteger(document.revision) || document.revision < 0) {
    throw new DomainError("INTEGRITY_FAILURE", "Document revision is invalid.");
  }
}

function assertCommand(command: DocumentKernelCommand): void {
  if (!command.commandId.trim() || !command.documentId.trim() || !Number.isSafeInteger(command.expectedRevision) || command.expectedRevision < 0) {
    throw new DomainError("VALIDATION_FAILED", "Document command identity and expected revision are required.");
  }
}

function applyTransition(document: DocumentKernelRecord, command: DocumentKernelCommand, actor: ActorContext, now: string): DocumentKernelRecord {
  const transition = transitions[command.type];
  if (!transition.from.includes(document.state)) throw new DomainError("INVALID_STATE", `Cannot ${command.type} a document in ${document.state}.`);
  if (document.revision !== command.expectedRevision) throw new DomainError("STALE_STATE", "Document revision has changed; reload before retrying.");
  if (command.type === "APPROVE" && document.generatedBy === actor.actorId) {
    throw new DomainError("FORBIDDEN_SCOPE", "The generating actor cannot approve the same document.");
  }
  if (command.type === "FINALIZE" && (document.approvedBy === actor.actorId || document.generatedBy === actor.actorId)) {
    throw new DomainError("FORBIDDEN_SCOPE", "Finalization must be performed by an actor separate from generation and approval.");
  }
  if (command.type === "GENERATE") {
    const artifactSha256 = String(command.payload.artifactSha256 ?? "");
    const artifactObjectId = String(command.payload.artifactObjectId ?? "");
    if (!/^[a-f0-9]{64}$/.test(artifactSha256) || !artifactObjectId.trim()) {
      throw new DomainError("VALIDATION_FAILED", "Generation requires a SHA-256 artifact and private storage object identity.");
    }
    return Object.freeze({ ...document, state: transition.to, revision: document.revision + 1, artifactSha256, artifactObjectId, generatedBy: actor.actorId, updatedAt: now });
  }
  if (command.type === "APPROVE") return Object.freeze({ ...document, state: transition.to, revision: document.revision + 1, approvedBy: actor.actorId, updatedAt: now });
  if (command.type === "FINALIZE") return Object.freeze({ ...document, state: transition.to, revision: document.revision + 1, finalizedAt: now, updatedAt: now });
  if (command.type === "REVISE") return Object.freeze({ ...document, state: transition.to, revision: document.revision + 1, artifactSha256: null, artifactObjectId: null, generatedBy: null, approvedBy: null, finalizedAt: null, updatedAt: now });
  return Object.freeze({ ...document, state: transition.to, revision: document.revision + 1, updatedAt: now });
}

export class DocumentEngineKernel {
  constructor(private readonly ports: DocumentKernelPorts) {}

  async execute(actor: ActorContext, command: DocumentKernelCommand): Promise<DocumentKernelRecord> {
    assertCommand(command);
    const key = actor.idempotencyKey;
    if (!key?.trim()) throw new DomainError("VALIDATION_FAILED", "A durable idempotency key is required for document commands.");
    const identity = documentIdempotencyIdentity(actor.actorId, key);
    const requestHash = documentSha256({ actorId: actor.actorId, role: actor.role, domain: actor.domain, scope: actor.scope, command });
    return this.ports.transaction(async (tx) => {
      const current = await tx.getDocument(command.documentId);
      if (!current) throw new DomainError("VALIDATION_FAILED", "Document does not exist.");
      assertDocument(current);
      // Re-authorize even exact retries. An idempotency key is not an access token.
      if (!(await this.ports.authorize(actor, current, command.type))) throw new DomainError("FORBIDDEN_SCOPE", "Actor is not authorized for this document command.");
      const replay = await tx.getIdempotency(identity);
      if (replay) {
        if (replay.actorId !== actor.actorId || replay.commandId !== command.commandId || replay.requestHash !== requestHash) {
          throw new DomainError("CONFLICT", "Idempotency key was reused with a different document command or authority context.");
        }
        return replay.response;
      }
      if (command.type === "VALIDATE") await this.ports.validateForGeneration(actor, current, command.payload);
      if (command.type === "GENERATE") {
        const artifactSha256 = String(command.payload.artifactSha256 ?? "");
        const artifactObjectId = String(command.payload.artifactObjectId ?? "");
        if (!(await this.ports.verifyPrivateArtifact(artifactObjectId, artifactSha256, current))) {
          throw new DomainError("INTEGRITY_FAILURE", "Private artifact is missing or its SHA-256 does not match.");
        }
      }
      const next = applyTransition(current, command, actor, this.ports.now());
      const event: DocumentKernelEvent = Object.freeze({
        id: tx.nextId(), documentId: current.id, commandId: command.commandId,
        eventType: `DOCUMENT_${command.type}`, actorId: actor.actorId,
        correlationId: actor.correlationId, occurredAt: next.updatedAt,
        revision: next.revision, payloadHash: documentSha256({ command, result: next }),
      });
      // The adapter must map this callback to one database transaction. State,
      // idempotency, immutable audit and outbox are intentionally inseparable.
      await tx.saveDocument(next);
      await tx.appendAudit(event);
      await tx.enqueueOutbox(event);
      await tx.saveIdempotency(Object.freeze({ key: identity, actorId: actor.actorId, commandId: command.commandId, requestHash, response: next }));
      return next;
    });
  }
}
