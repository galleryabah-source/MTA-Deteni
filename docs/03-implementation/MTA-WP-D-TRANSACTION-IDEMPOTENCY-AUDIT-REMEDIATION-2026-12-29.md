# MTA DETENI — WP-D Transaction, Idempotency & Audit Forensic Remediation

Date: 2026-12-29  
Baseline: `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
Branch: `fix/wp-d-idempotency-inprogress-failclosed-2026-12-29`  
Head: tracked by the current PR head commit; this document is not a fixed-head certification  
Status: APPLICATION CONTRACT HARDENED / DURABLE ADMISSION AND LIVE DB PROOF OPEN / PRODUCTION NO-GO

## 1. Confirmed findings

### TX-IDEM-001 — same-key IN_PROGRESS was incorrectly executable

`src/application/idempotency-contract.ts` previously returned `EXECUTE` for every same-hash record except COMPLETED. That means a persisted IN_PROGRESS record was indistinguishable from a new key at the decision layer. The P9.7 kernel contract explicitly says an IN_PROGRESS duplicate must not execute a second command.

### TX-IDEM-002 — FAILED state was also implicitly executable

The same fallback treated FAILED as EXECUTE. The repository contract does not define a safe automatic retry policy for a persisted FAILED key. A retry could be unsafe if the prior attempt's external or partially committed effects were uncertain.

### TX-IDEM-003 — application adapter has no proven durable implementation

`MutationIntegrationStores.claimIdempotency` is optional. The application integration calls it when available, but can proceed to `saveIdempotency` when absent. A repository search found implementations in synthetic harnesses and tests, but no concrete runtime `MutationIntegrationStores` adapter. `createP96DatabaseAdapter` accepts an injected driver; the repository search found only its definition and tests, and the generic `createDatabaseAdapterContract` explicitly returns `DATABASE_ADAPTER_RUNTIME_NOT_BOUND`. Therefore the TypeScript application abstraction is not evidence of a production PostgreSQL reservation adapter. This finding is about the application abstraction, not the separate SQL RPC path used by `mta-api`.

### TX-IDEM-004 — response replay returns no response payload

The generic `executeCriticalMutation` replay path returns `value: undefined`; it preserves only the response fingerprint in the record. A fingerprint is not a replayable response. This contract is adequate only if the caller reconstructs a response through a separately proven canonical read path. That behavior is not established by this WP-D review.

## 2. Source remediation

This branch changes the deterministic idempotency decision into five explicit outcomes:
- no record: `EXECUTE`;
- same hash + `COMPLETED`: `REPLAY`;
- different hash: `CONFLICT`;
- same hash + `IN_PROGRESS`: `IN_PROGRESS`;
- same hash + `FAILED`: `FAILED`.

The generic mutation integration now fails closed for IN_PROGRESS and FAILED. FAILED requires a new idempotency key; it is not silently re-executed. The transaction boundary exposes the full decision union. Regression tests cover both states and verify no domain mutation, audit, or outbox side effects occur.

## 3. Controls preserved

- Completed same-key requests remain replay-only.
- Same key with different request hash remains conflict.
- Critical mutation still requires transaction, mandatory audit, and outbox evidence.
- Audit/outbox failure remains transaction-failing.
- No SQL or migration changes were made.
- No database connection, production mutation, migration apply, or merge was performed.

## 4. WP-D.2 runtime wiring forensic findings

### TX-IDEM-005 — actual API mutation path is separate from the TypeScript application abstraction

The `mta-api` Edge Function calls Supabase RPCs directly. The inspected route uses dedicated transaction RPCs for detainee activity/health notes, movement, and backup restore. Generic mutation writes are sent to `mta_execute_idempotent_mutation`; generic writes to protected lifecycle resources (movements, placements, leaves, documents) are explicitly rejected with a canonical-command-required response. This is a positive route-level control in source. It does not prove that every protected lifecycle has a complete dedicated write route or that the database functions are deployed.

### TX-IDEM-006 — public generic mutation RPC wrapper is not in the deployable migration set

`supabase/functions/mta-api/index.ts` calls `mta_execute_idempotent_mutation`. The repository contains `mta_internal.execute_idempotent_mutation` in `supabase/migrations/20260930143000_mta_master_block_room_mutation_allowlist_v1.sql`, but the matching `public.mta_execute_idempotent_mutation` wrapper was found only under `docs/03-implementation/P9.7-recovered-migration-sources/20260922220814_mta_p97_durable_idempotency_rpc_wrapper_v1.sql`, not in the deployable `supabase/migrations/` directory. This is a source migration/provenance gap. The live catalog was not queried; do not infer whether the wrapper currently exists in any deployed database.

### TX-IDEM-007 — generic SQL path has a durable transaction pattern, but no live contention proof

The generic internal SQL function uses the `idempotency_keys` primary key, `SELECT ... FOR UPDATE`, `INSERT ... ON CONFLICT DO NOTHING`, and a second locked read. It performs the domain write, mandatory audit insert, outbox insert, and completed response update inside the same RPC transaction. This is materially stronger than the optional TypeScript store hook. However, the public wrapper migration gap and lack of controlled PostgreSQL contention evidence prevent certification of the route.

### TX-IDEM-008 — generic idempotency identity is not fully bound to actor/scope

The Edge API computes the generic request hash from method, resource, resource ID, and body. Actor identity is supplied separately in the audit payload; it is not part of that request hash. The SQL idempotency key is globally unique and the replay branch returns the stored response for a matching key/hash before validating the new audit actor payload. API authorization is performed before the RPC, which is a meaningful control, but the durable idempotency identity itself is not explicitly bound to actor and canonical scope. Treat this as an unresolved cross-actor replay/provenance risk requiring a design decision and tests; no live exploit is asserted.

### TX-IDEM-009 — two different replay contracts exist

The generic TypeScript `executeCriticalMutation` replay path returns `value: undefined` and stores only a response fingerprint. The SQL RPC path stores and returns a JSON response snapshot. The two contracts are not equivalent. The application abstraction needs a deterministic replay response contract or a documented canonical read-after-replay strategy.

## 5. CI remediation added to this branch

- Updated the synthetic concurrent duplicate assertion to accept the new explicit `IDEMPOTENCY_IN_PROGRESS` result or the existing `IDEMPOTENCY_CONCURRENT_EXECUTION_BLOCKED` race result. The test still requires exactly one successful execution, one rejection, one audit, and one outbox event.
- Pinned browser workflow runners to `ubuntu-24.04` because Playwright 1.55.0 cannot install Chromium dependencies on the `ubuntu-26.04` runner image.
- These are CI/source changes only. CI must be rerun on the latest PR head.

## 6. Remaining WP-D blockers

1. Decide whether `MtaApplicationServices` is a supported runtime path. If yes, make durable atomic reservation mandatory and bind a concrete PostgreSQL adapter; otherwise mark it as a contract/test harness and prevent it being mistaken for the deployed mutation path.
2. Add the public generic RPC wrapper to a reviewed deployable migration only after migration freeze is explicitly lifted and the migration is authorized. Until then, retain the source/provenance blocker.
3. Prove same-key concurrent requests against an isolated non-production PostgreSQL database: exactly one domain mutation, one audit, one outbox event, and identical replay payload.
4. Bind idempotency to actor, command type, aggregate identity, tenant/scope and request hash, or document and test an equivalent safe principal-scoping rule.
5. Define a replay payload contract for the TypeScript application abstraction; do not confuse a fingerprint with a response snapshot.
6. Verify rollback after failures at domain mutation, audit insertion, outbox insertion, and response persistence.
7. Reconcile every protected lifecycle route with its dedicated transaction command; verify no generic route or alternate admin path bypasses it.
8. Reconcile direct admin configuration mutations that write configuration and audit in separate operations (including AI settings) under the wider mutation/audit workstream.

## 7. Evidence boundary

This is a source-level contract correction with tests added. CI must run on the PR head. No live PostgreSQL concurrency test or production certification is inferred. P9.7 remains `CONTRACT HARDENED / LIVE IMPLEMENTATION NOT VERIFIED`; production readiness remains NO-GO.
