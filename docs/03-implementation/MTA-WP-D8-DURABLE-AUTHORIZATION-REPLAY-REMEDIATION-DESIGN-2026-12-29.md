# MTA DETENI — WP-D.8 Durable Authorization & Replay Remediation Design
Date: 2026-12-29
Target branch: fix/wp-d-idempotency-inprogress-failclosed-2026-12-29
Design baseline: source reviewed at PR #343 head 8bbc309fb4f887283aa1305e0badd787c6e6b154; forensic addendum commit 23ac325f9d361e88996f517799a852a98f7a35f1.
Status: DESIGN ONLY — no SQL migration, database execution, production mutation, deployment, Auth/Storage changes, or merge.
Governance: MIGRATION_FREEZE=TRUE, AI_ENABLED=FALSE, production write gate OFF, production readiness NO-GO.

## 1. Objective
Close the durable idempotency authorization gap without weakening fail-closed behavior. A replay is a protected read of a previously committed mutation result. It must be authorized against the current actor, current active membership, current resource scope, and same operation identity before the stored result can be returned.

## 2. Confirmed baseline constraints
1. mta_internal.idempotency_keys currently has a globally unique idempotency_key primary key and stores request_hash, status, response jsonb, and timestamps.
2. Movement and generic mutation RPCs inspect and return an existing response before validating actor and current scope.
3. Movement and generic API hashes do not bind actor/scope identity.
4. Detainee-note RPC provides a positive pattern: active profile, role, target detainee, and active scope membership are checked before idempotency replay lookup.
5. Restore SQL owns a canonical BACKUP_RESTORE audit event, but the Edge API also writes one; restore replay can precede actor authorization and the function deletes the existing audit ledger.
6. Pure TypeScript identity/snapshot helpers are not wired to Edge API or durable SQL records.

## 3. Canonical request identity
Define a versioned, normalized envelope containing: identity_version; principal_id; scope_id; canonical command; aggregate_type; aggregate_id; idempotency_key; request_hash.
- principal_id comes only from the verified auth.getUser() subject; never from request JSON.
- scope_id is resolved from the target aggregate inside the trusted transaction boundary; never from request JSON.
- command is an allowlisted canonical command name.
- aggregate type/id are resolved from the target row and command.
- request_hash is SHA-256 over canonical command payload after schema validation and normalization.
The identity_hash is SHA-256 over canonical JSON of the envelope excluding identity_hash itself. Persist individual identity columns and the identity hash for forensic queries.

### Trust boundary
- Edge API authenticates the bearer token and resolves the authenticated user.
- SQL RPC independently validates that p_actor_user_id corresponds to an active profile; service-role invocation does not make caller-supplied actor identity trustworthy.
- SQL resolves target scope from locked domain rows.
- Cross-scope commands require a separately reviewed allowlisted policy. Do not silently treat OWNER/ADMIN as global scope bypass.
- Create operations resolve scope from an authorized parent or active membership under an explicit rule; never trust arbitrary scope_id in request JSON.

## 4. Required transaction order
Inside the same PostgreSQL transaction:
1. Validate input shape, key, command, hash format, and allowed operation.
2. Resolve and lock active actor profile; verify role.
3. Resolve target aggregate and lock relevant row(s), or resolve the parent row for create commands.
4. Resolve canonical scope from database rows.
5. Validate current active membership and resource/action permission for every actor, including OWNER/ADMIN unless an explicitly approved global-access policy says otherwise.
6. Acquire the idempotency-key serialization lock or atomically reserve the key.
7. Load the idempotency record.
8. Compare complete canonical identity and request hash. Any principal, scope, command, aggregate, identity-version, or payload mismatch returns conflict without disclosing stored response.
9. Same identity + COMPLETED returns exact stored response as replay; IN_PROGRESS never executes again; FAILED fails closed and requires a new key or governed recovery.
10. If absent, reserve as IN_PROGRESS atomically.
11. Execute domain mutation, append audit, append outbox, and persist completed response in the same transaction.
12. Commit. Do not claim durable FAILED if the failure state rolls back with the transaction; any separately persisted FAILED state requires its own explicit recovery design.

### Locking and concurrency
- Keep one serialization primitive per key. Unique constraint is necessary; callers must handle INSERT ON CONFLICT races by re-reading and validating identity after lock acquisition.
- Prefer row-level locking after atomic insert; use advisory lock only when needed to serialize first-time insertion, with identical normalization documented across functions.
- Document and test a consistent lock order: actor/profile, aggregate/scope parent, idempotency record, then dependent domain rows. If a command requires another safe order, document it.
- Do not create placeholder rows with status COMPLETED and empty response. The state machine must represent IN_PROGRESS, COMPLETED, FAILED honestly. Review the current status check constraint before assuming these values can be stored.

## 5. Durable schema proposal (not executable SQL)
After compatibility review, add: identity_version integer; principal_id uuid; scope_id uuid (nullable only for approved non-scoped commands); command text; aggregate_type text; aggregate_id text; identity_hash char(64); response_snapshot jsonb or equivalent versioned durable response; explicit status state machine.
Preserve the current globally unique key behavior initially. A key collision across principals returns an opaque conflict, never replay. Consider composite uniqueness only after cross-command behavior and existing rows are reconciled.
Legacy rows without verifiable actor/scope/command identity are legacy-unbound and must not be replayed. Return a fail-closed legacy-key conflict and require a new key. Do not infer identity from audit metadata without governed one-to-one provenance. Preserve rows; no mass delete/reset.

## 6. Durable response snapshot
Persist atomically: schema version, HTTP status, content type, canonical JSON body, committed timestamp, and SHA-256 fingerprint. Replay returns the stored status/content type/body after current authorization and identity comparison.
Do not silently overwrite the original canonical body with new request/correlation IDs. If replay metadata is needed, expose it in a documented header or wrapper. Current reconstruction of 201/200 from a replay boolean is not exact replay.
Wire the pure TypeScript helper only after the SQL storage contract exists; helper unit tests alone are not end-to-end evidence.

## 7. Restore remediation design
1. Edge API may reject non-OWNER early; SQL independently locks and validates active actor profile and explicit restore permission before replay lookup.
2. Derive scope count/target scope from current DB and manifest; reject ambiguous or cross-scope payloads.
3. Bind identity to actor, scope, BACKUP_RESTORE command, backup ID, payload fingerprint, and request hash.
4. Return prior restore only after the same actor remains authorized and identity matches.
5. SQL is the sole owner of canonical restore audit. Remove the Edge API duplicate audit insert in a source patch after confirming this SQL contract.
6. Never delete mta_audit_events. Preserve the immutable ledger and append one restore event. Historical audit rows in backups require append-only import/reconciliation with provenance and duplicate detection.
7. Keep domain rows, canonical audit, idempotency record, and any restore outbox event atomic.
8. Same-key same-identity replay must not repeat destructive work; different actor/payload on same key must fail closed.

## 8. Route decisions
| Path | Required action |
|---|---|
| Movement RPC | Bind actor/scope/command/aggregate identity; authorize before replay; use explicit state machine and snapshot. |
| Generic mutation RPC | Resolve actor and target scope in SQL; enforce action policy before replay; reject unapproved global bypass. |
| Detainee notes | Preserve authorization-before-replay; consider explicit identity fields for uniformity. |
| Backup restore | Dedicated restore identity and authorization-before-replay; one audit owner; preserve immutable ledger. |
| Admin user/config/AI config | Separate route inventory and dedicated transaction design; do not imply generic mutation covers them. |

## 9. Required regression evidence
- Same actor/scope/command/aggregate/key/payload => exact replay; no second mutation/audit/outbox.
- Different actor with same key/payload => opaque conflict; no response disclosure or side effect.
- Membership revoked after original commit => replay denied; no response disclosure.
- Target moved to another scope => replay denied or identity conflict.
- Same key with different command/aggregate/payload => conflict.
- Concurrent same-key requests => exactly one domain commit, audit, and outbox; loser gets IN_PROGRESS or replay only after commit.
- IN_PROGRESS never executes a second mutation; FAILED fails closed; legacy-unbound key never replays.
- Tampered snapshot fails integrity validation and returns no response.
- Restore duplicate submission => one restore and one canonical audit event.
- Restore actor inactive/revoked before replay => denied before replay.
- Restore preserves prior immutable audit rows and appends one restore event.
- Audit immutability triggers and foreign keys remain satisfied.

## 10. Delivery gates
WP-D.8 is design only. Before implementation: review current schema constraints and every RPC caller; resolve OWNER/ADMIN active-membership policy; confirm command/aggregate mappings and create-scope resolution; specify IN_PROGRESS/FAILED/legacy status semantics; prepare additive migration with backfill and rollback strategy; implement on isolated branch as draft; run static/unit/domain tests and controlled isolated PostgreSQL integration tests.
No migration apply, deployment, production write, or merge without explicit authorization and required gates.

## 11. Evidence boundary
This is a repository-source design proposal, not proof of deployed function definitions, live RLS/Storage policies, database state, runtime replay behavior, or production readiness. No live database or production action was performed.