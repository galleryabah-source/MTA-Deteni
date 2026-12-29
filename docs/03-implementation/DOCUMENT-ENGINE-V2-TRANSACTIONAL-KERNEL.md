# Document Engine v2 — Transactional Kernel and Production Readiness

## Purpose

This document records the modernized domain kernel and the production activation boundary for MTA DETENI documents. It extends the existing P10 document contract and the Daily Guard Report contract; it does not replace approved templates or process-owner authority.

## Architecture

```text
Authenticated request + correlation + idempotency key
  -> server command boundary
  -> scope/role/action authorization
  -> document lifecycle kernel
  -> one database transaction
       - compare expected revision
       - persist state transition
       - persist idempotency response
       - append immutable audit event
       - enqueue outbox event
  -> asynchronous artifact worker
       - resolve immutable template version
       - validate structured source snapshot
       - render DOCX/PDF with pinned renderer
       - verify SHA-256 and metadata
       - upload to private object storage
       - reconcile object registry and document artifact
  -> authorized short-lived download grant
  -> download audit + retention/archive
```

## Lifecycle

The v2 kernel defines these explicit states:

`DRAFT → READY_FOR_GENERATION → GENERATED → REVIEW → APPROVED → FINAL → ARCHIVED`

A review may transition to `REVISION_REQUIRED`, then back to `DRAFT` through a new revision. A finalized artifact is never silently overwritten. Every command requires an expected revision and durable idempotency key.

## Transactional guarantees

The persistence adapter must implement the kernel transaction callback with a single PostgreSQL transaction. The document state, idempotency response, immutable audit record and outbox record must commit or roll back together. A database adapter that performs these writes independently does not satisfy this contract.\n\nThe PostgreSQL adapter must lock the document row (`SELECT ... FOR UPDATE`) before checking the expected revision, and enforce unique constraints for the actor/idempotency identity and command/event identity. Outbox delivery is at-least-once; consumers must deduplicate by event ID. Audit rows are append-only. The application must not claim exactly-once delivery across the database and external object storage; storage writes are reconciled through an idempotent outbox worker.

The kernel rejects:
- missing actor/idempotency/command identity;
- cross-command idempotency-key reuse;
- stale expected revisions;
- illegal lifecycle transitions;
- generation without SHA-256 and private object identity;
- approval by the same actor who generated the artifact;
- unauthorized scope/action.

## Artifact integrity

- SHA-256 is used for canonical command payloads and generated artifact bytes.
- The template registry must bind template ID, version, effective dates, owner, authority, and exact template asset SHA-256. The application rendering kernel now verifies the supplied template bytes against that SHA-256, pins renderer name/version/container digest, renders twice to detect nondeterminism, enforces output size limits, and verifies the output checksum.
- The source snapshot hash, template hash, renderer name/version, artifact hash, object ID, generation actor and timestamp are retained.
- Storage reconciliation must be idempotent and detect missing objects, hash drift, orphaned objects and duplicate uploads.
- A deterministic renderer must be pinned by container/image digest and font package versions.

## Security and privacy

- All permissions are checked server-side; browser controls are not authorization.
- Scope is evaluated against the document and its source aggregate.
- Technical administrators do not automatically gain substantive detainee access.
- Restricted health/biometric data is excluded by default and must not enter document snapshots.
- Storage keys are opaque and private. No service-role secret or permanent public object URL is exposed to clients.
- Download grants are short-lived, single-purpose and independently authorized for each document.
- Approval and issuance remain distinct from generation.

## Rendering and template governance

The two MVP office documents remain:
1. Surat Izin Keluar Sementara — DOCX.
2. Surat Tugas Pengawalan — DOCX.

The Daily Guard Report remains a separate 11-page PDF template contract. The final renderer cannot be certified until the sanitized, approved template asset and official visual assets are supplied and their checksums recorded. Existing reference text output and synthetic renderer evidence are not PDF certification.

## Measurable operational controls

The production adapter should publish metrics without exposing personal data:

| Metric | Target / control |
|---|---|
| Command idempotency replay | 100% exact response replay, zero duplicate audit/outbox |
| Transaction integrity | 100% state + audit + outbox atomic commits |
| Unauthorized command | 100% denied and audited |
| Artifact SHA-256 verification | 100% verified before issue/download |
| Renderer/template binding | 100% immutable version binding |
| Orphan object reconciliation | Alert on any unresolved object after retry window |
| Download authorization | 100% per-object server authorization |
| Finalized document mutation | 0 in-place updates |
| Production synthetic data | 0 |
| P95 command latency | Baseline first; set SLO after controlled staging measurement |
| P95 render latency | Baseline by template/page/photo count; set SLO after staging measurement |

No arbitrary latency threshold is declared before a representative staging baseline is measured.

## Staged delivery

- D5.8: production UI fail-closed boundary — implemented in PR #360.
- D5.9: domain lifecycle kernel v2 and transaction contract — implemented in this branch; persistence adapter remains required.\n- D5.10: renderer certification port — implemented as an adapter contract with template hash, renderer image digest, repeat-render determinism and output checksum tests; a real pinned renderer and approved assets remain required.
- D5.10: PostgreSQL transaction adapter + schema/constraints — requires isolated staging database and explicit migration review.
- D5.11: pinned DOCX/PDF renderer + approved template assets — blocked on sanitized process-owner template assets and renderer selection.
- D5.12: private storage adapter + reconciliation — requires staging bucket policy and integration evidence.
- D5.13: authorized download, PDF-backed ZIP, retention and audit — requires D5.10–D5.12.
- D5.14: adversarial integration, visual regression, mobile acceptance and production release gate.

## Release decision

This kernel is domain logic and a persistence contract, not a deployed document service. No migration, bucket policy, production write gate, or production deployment is authorized by this change. Production activation remains NO-GO until the staged persistence, renderer, storage, authorization, audit, and acceptance evidence is complete.
