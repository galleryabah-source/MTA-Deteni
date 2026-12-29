# MTA DETENI — WP-D Transaction, Idempotency & Audit Forensic Remediation

Date: 2026-12-29  
Baseline: `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
Branch: `fix/wp-d-idempotency-inprogress-failclosed-2026-12-29`  
Head: `5fddb4efb89ace305d3298cf086bb3780093766a`  
Status: APPLICATION CONTRACT HARDENED / DURABLE ADMISSION AND LIVE DB PROOF OPEN / PRODUCTION NO-GO

## 1. Confirmed findings

### TX-IDEM-001 — same-key IN_PROGRESS was incorrectly executable

`src/application/idempotency-contract.ts` previously returned `EXECUTE` for every same-hash record except COMPLETED. That means a persisted IN_PROGRESS record was indistinguishable from a new key at the decision layer. The P9.7 kernel contract explicitly says an IN_PROGRESS duplicate must not execute a second command.

### TX-IDEM-002 — FAILED state was also implicitly executable

The same fallback treated FAILED as EXECUTE. The repository contract does not define a safe automatic retry policy for a persisted FAILED key. A retry could be unsafe if the prior attempt's external or partially committed effects were uncertain.

### TX-IDEM-003 — atomic reservation remains adapter-dependent

`MutationIntegrationStores.claimIdempotency` is optional. The application integration calls it when available, but can proceed to `saveIdempotency` when absent. The interface comment recommends a unique constraint/transaction for production, but the type contract does not enforce it. The repository's generic database adapter remains an unbound contract and does not establish live PostgreSQL contention behavior. This remains an unresolved concurrency boundary; no claim is made that current production wiring is safe or unsafe without inspecting that wiring.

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

## 4. Remaining WP-D blockers

1. Make atomic idempotency reservation a mandatory production adapter capability, backed by a unique constraint and a single DB transaction.
2. Prove same-key concurrent requests under PostgreSQL contention: exactly one domain mutation, one audit, one outbox event.
3. Define and implement safe replay payload semantics; do not confuse a response fingerprint with a response snapshot.
4. Bind actor, command type, aggregate identity, tenant/scope and request hash to the durable idempotency identity so keys cannot be replayed across security contexts.
5. Verify rollback behavior for failures after domain mutation, audit insertion, and outbox insertion.
6. Reconcile generic application contracts with the dedicated movement/leave/placement command paths and ensure no route bypasses the canonical transaction.

## 5. Evidence boundary

This is a source-level contract correction with tests added. CI must run on the PR head. No live PostgreSQL concurrency test or production certification is inferred. P9.7 remains `CONTRACT HARDENED / LIVE IMPLEMENTATION NOT VERIFIED`; production readiness remains NO-GO.
