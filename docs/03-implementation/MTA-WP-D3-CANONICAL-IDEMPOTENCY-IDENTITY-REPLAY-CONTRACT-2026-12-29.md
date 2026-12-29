# MTA DETENI — WP-D.3 Canonical Idempotency Identity & Replay Contract

Date: 2026-12-29  
Baseline: `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
Working branch: `fix/wp-d-idempotency-inprogress-failclosed-2026-12-29`  
Related PR: #343 (draft; no merge authorization)  
Status: DESIGN RECORDED / PURE IDENTITY + RESPONSE SNAPSHOT CONTRACTS ADDED / NOT WIRED TO RUNTIME / CI PENDING / PRODUCTION NO-GO

## 1. Purpose and boundary

Define one canonical identity and replay contract for critical mutations across the TypeScript application abstraction and PostgreSQL RPC paths. This document is a source-level design artifact only. It does not change SQL, migration files, deployed configuration, database state, or production behavior.

## 2. Source evidence reviewed

- `src/application/idempotency-contract.ts`: current record carries key, command type, request hash and status, but no actor, canonical scope, aggregate identity or replay response.
- `src/application/mutation-integration.ts`: `claimIdempotency` remains optional; completed replay returns `value: undefined`; store operations are injected separately from the transaction runner.
- `src/application/mta-application-services.ts`: authorization receives actor, command and aggregate, while the request hash is passed separately.
- `supabase/functions/mta-api/index.ts`: movement request hash is derived from method, resource and body; actor is passed separately to the RPC. Generic mutation identity is likewise built from request material while actor context is separately supplied to audit.
- `supabase/migrations/20260927123000_mta_transactional_movement_v1.sql`: movement RPC reads and may return an existing idempotency response before validating the supplied actor profile and scope.
- `supabase/migrations/20260930143000_mta_master_block_room_mutation_allowlist_v1.sql`: generic internal RPC checks the idempotency row and may return its stored response before extracting/validating the audit actor. Its durable transaction includes domain write, audit, outbox and response persistence.
- `src/application/database-adapter-contract.ts`: generic adapter is explicitly unbound at runtime (`DATABASE_ADAPTER_RUNTIME_NOT_BOUND`).
- `docs/03-implementation/MTA-WP-D-TRANSACTION-IDEMPOTENCY-AUDIT-REMEDIATION-2026-12-29.md`: prior WP-D.2 forensic findings.

These are repository-source observations. No live database catalog, deployed function, or runtime request was queried in this work.


## 2A. WP-D.3B — application runtime boundary classification

Repository searches on the canonical baseline found:
- `MtaApplicationServices` referenced by `src/application/lifecycle-orchestration.ts` and `src/application/application-orchestration.ts`.
- The orchestration functions are exercised by synthetic/unit test files; no production Edge Function import or runtime bootstrap binding to `MtaApplicationServices` was found in the inspected source.
- `supabase/functions/mta-api/index.ts` calls Supabase RPCs directly for the actual API mutation paths.
- `createDatabaseAdapterContract` deliberately throws `DATABASE_ADAPTER_RUNTIME_NOT_BOUND`; its own test describes the adapter as non-executable until runtime binding is authorized.
- Implementations of `MutationIntegrationStores` found in the source/test search are test/synthetic harnesses; no concrete PostgreSQL-backed implementation was identified.

**Classification:** treat `MtaApplicationServices` and `executeCriticalMutation` as an application orchestration contract / synthetic integration seam, not as a proven deployed mutation runtime. Do not wire this seam into production or label it production-ready until a concrete durable adapter, transaction-bound stores, runtime composition root, and controlled PostgreSQL evidence exist. This classification does not weaken or replace the direct Supabase RPC mutation boundary.

## 2B. WP-D.3C — response snapshot contract added

Added:
- `src/application/idempotency-response-snapshot.ts`
- `test/idempotency-response-snapshot.test.ts`

The pure contract defines a versioned snapshot containing status code, content type, canonical JSON body, committed timestamp, and SHA-256 response fingerprint. Replay validates the fingerprint and returns the stored status/content type/body without re-running the domain operation.

**Boundary:** this helper is not yet persisted by `IdempotencyRecord`, `MutationIntegrationStores`, or the direct Supabase RPC path. It establishes the typed response contract and tests only; no runtime replay behavior is claimed until persistence and retrieval are integrated and verified.

## 3. Canonical identity contract

For every critical mutation, derive a canonical identity envelope before attempting a durable reservation:

| Field | Requirement |
|---|---|
| `principal_id` | Authenticated actor UUID; never trusted from request body |
| `canonical_scope_id` | Server-resolved active scope/membership identity |
| `command_type` | Allowlisted domain command, not arbitrary route/table name |
| `aggregate_type` | Canonical domain aggregate |
| `aggregate_id` | Stable target aggregate identifier |
| `idempotency_key` | Client-supplied opaque key, length/format validated |
| `request_hash` | SHA-256 of canonicalized command payload and immutable command metadata |
| `identity_version` | Versioned identity encoding for future compatibility |

The canonical digest is:

`SHA256(identity_version || principal_id || canonical_scope_id || command_type || aggregate_type || aggregate_id || canonical_request_hash)`

Use an unambiguous canonical serialization (fixed field order, explicit null handling, normalized identifiers, stable JSON rules). Do not concatenate ambiguous strings without length-prefixing or an equivalent canonical encoding.

### Required decision

The default policy is **actor-bound and scope-bound replay**. A different actor, even within the same scope, must not receive another actor's stored response merely by presenting the same key and body. A future delegated-retry model may be considered only as an explicit, separately authorized policy with audit evidence; it is not implicit in the current contract.

A key collision with a different identity envelope or request hash returns a deterministic conflict and never executes the mutation.

## 4. Authorization-before-replay rule

A replay is still a data disclosure and must be authorized.

Before reading or returning a stored response, the transaction boundary must:
1. authenticate the caller at the API boundary;
2. resolve the current active profile and membership;
3. validate current permission for the command and aggregate;
4. resolve and validate the canonical scope of the target;
5. compare the stored principal/scope/command/aggregate identity with the current request;
6. only then return the stored response snapshot.

This ordering is required for both the generic idempotent mutation RPC and dedicated lifecycle RPCs (including movement). A service-role-only RPC must still validate the actor identity supplied by its trusted API caller; service-role execution alone is not proof of end-user authorization.

The current source ordering in movement and generic SQL RPCs is a remediation target, not a claim that a live exploit has been demonstrated.

## 5. Atomic reservation and transaction contract

The durable reservation, domain mutation, mandatory audit, outbox event and response snapshot must be committed in one PostgreSQL transaction.

Required behavior:
- First request atomically claims the unique idempotency identity.
- Concurrent same-identity request waits for the reservation outcome or receives a deterministic in-progress response; it never executes a second domain mutation.
- Same key with a different identity or request hash returns conflict.
- A transaction rollback removes the reservation and every associated domain/audit/outbox/response write.
- A committed request stores one immutable response snapshot and one audit/outbox pair.
- A timeout after commit is recovered by reading and returning the exact committed response snapshot.
- A stale or incomplete durable record fails closed and requires governed reconciliation; it is not silently re-executed.

The current SQL movement and generic mutation paths use a unique key plus row locking and keep the write/audit/outbox/response operations in one RPC transaction. The TypeScript abstraction does not yet prove an equivalent durable adapter. Its optional `claimIdempotency` hook and separately injected store/transaction interfaces are not sufficient production evidence.

## 6. Canonical replay response

Persist a versioned response envelope, not only a fingerprint:

- response schema version;
- HTTP status (where applicable);
- content type;
- canonical response body;
- response fingerprint;
- command/aggregate identity reference;
- committed timestamp.

The replay path returns the original response body and status. Replay metadata should be conveyed separately (for example, a response header or a non-semantic transport field) so the domain response remains deterministic. Do not expose internal audit/outbox identifiers unless they are part of the original authorized response contract.

A response fingerprint verifies integrity; it cannot reconstruct a response. The TypeScript `value: undefined` replay result therefore remains incomplete until it either returns the persisted snapshot or uses a documented, authorization-checked canonical read-after-replay contract.

## 7. Failure-state policy

| State | Same identity + same hash | Different identity/hash |
|---|---|---|
| No committed record | Atomically reserve and execute | N/A |
| In progress | Wait or fail closed; never execute twice | Conflict |
| Completed | Return exact stored response | Conflict |
| Failed / uncertain | Fail closed; explicit reconciliation or new governed attempt | Conflict |

Do not persist a terminal FAILED state for a transaction that has fully rolled back unless the system intentionally records an out-of-transaction failure ledger. If an external side effect exists, it must be represented through an outbox/inbox or another durable state machine; do not claim PostgreSQL rollback undoes an external side effect.

## 8. Required remediation sequence

1. **WP-D.3A — Identity envelope:** source helper and unit tests have been added on this branch (`src/application/canonical-idempotency-identity.ts`, `test/canonical-idempotency-identity.test.ts`). The helper binds principal, scope, command, aggregate, key and canonical request hash. CI/typecheck has not yet been observed on this new head, and the helper is not yet wired into mutation routes or durable stores.
2. **WP-D.3B — Runtime boundary classification:** source review classifies `MtaApplicationServices` as an orchestration contract / synthetic integration seam, not a proven production runtime. Keep it separate from direct Supabase RPC routes until a real durable adapter and runtime composition root exist.
3. **WP-D.3C — Replay contract:** the versioned response snapshot helper and deterministic tests are added; next implement persistence/retrieval only after the durable runtime boundary is approved.
4. **WP-D.3D — SQL remediation proposal:** prepare reviewed migration diffs for actor/scope validation before replay, identity binding, and wrapper provenance. Do not apply while migration freeze is active.
5. **WP-D.3E — Controlled PostgreSQL proof:** after explicit authorization and isolated non-production DB availability, run same-key concurrent tests and failure injection. Required assertions: one domain mutation, one audit, one outbox event, exact response replay, cross-actor denial, cross-scope denial, and full rollback.
6. **WP-D.3F — Route matrix:** reconcile every mutation endpoint and dedicated lifecycle command, including admin configuration and AI settings, against the canonical identity/transaction contract.

## 9. Acceptance gates

- [ ] Identity digest binds principal, active scope, command, aggregate and canonical request.
- [ ] Authorization and scope validation occur before replay response disclosure.
- [ ] Durable atomic reservation is mandatory on every supported runtime mutation path.
- [ ] Domain write, audit, outbox and response snapshot share one transaction.
- [ ] Same-key concurrency yields exactly one committed mutation.
- [ ] Replay returns byte-equivalent canonical response body/status.
- [ ] Cross-actor and cross-scope replay are denied.
- [ ] Rollback is proven for domain, audit, outbox and response persistence failures.
- [ ] Every protected lifecycle route uses its canonical command.
- [ ] Deployable migration provenance and live catalog state are independently verified.

## 10. Governance and evidence boundary

- `MIGRATION_FREEZE = TRUE`
- `AI_ENABLED = FALSE`
- Production write gate remains OFF.
- Production readiness remains NO-GO.
- No SQL or migration file was changed.
- No database connection, DDL/DML, migration apply, Auth/Storage setting change, production deployment or merge was performed.
- PR #343 remains draft.

**Current WP-D.3 status:** design contract, pure identity helper/tests, and pure response snapshot helper/tests are added. Runtime wiring, durable snapshot persistence/retrieval, SQL remediation, and live database proof remain open. The latest commits have no reported CI runs/status checks yet; do not infer tests passed.
