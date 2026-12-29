# MTA DETENI — WP-D.4–D.7 Idempotency Integration & Mutation Route Forensic Review
Date: 2026-12-29
Reviewed ref: 8bbc309fb4f887283aa1305e0badd787c6e6b154
Scope: source-only review of `supabase/functions/mta-api/index.ts`, movement transaction migration, generic idempotent mutation migration, and WP-D identity/response helpers.
Governance: `MIGRATION_FREEZE=TRUE`; no SQL apply, database execution, Auth/Storage changes, production writes, deployment, or merge performed.

## Executive result

WP-D.3's canonical identity and response snapshot helpers remain pure application contracts. They are not wired into the actual Edge API RPC paths or the durable idempotency table. The API currently computes request hashes from request payloads that do not bind the authenticated principal or server-resolved scope. The durable idempotency table uses a globally unique `idempotency_key` primary key. Two SQL mutation functions return an existing response before validating the current actor and scope. These conditions create a cross-principal / stale-membership replay authorization risk that must be closed before production readiness.

This review is source evidence only. It does not establish deployed database function definitions or live policy state.

## Findings

### WP-D4 — Canonical identity is not integrated

**D4-001 — Actor/scope identity omitted from API request hash (HIGH).**
- `supabase/functions/mta-api/index.ts` movement route computes `sha256(stableJson({method,resource,body}))` and passes authenticated `user.id` separately as `p_actor_user_id`.
- Generic mutation computes `sha256(stableJson({method,resource,id,body}))`; actor is only placed in the audit payload, not the hash.
- Detainee note route includes actor in its payload hash, but scope is not explicitly included.
- The new `createCanonicalIdempotencyIdentity` helper binds principal, canonical scope, command, aggregate, key, and request hash, but no callsite imports or invokes it in the inspected Edge API.
- Therefore current production-path source does not yet enforce the WP-D3 identity envelope.

**Required design:** derive principal only from verified `auth.getUser()`; derive canonical scope from an active membership lookup performed server-side for the target aggregate; never accept principal/scope identity from request JSON. Hash the complete canonical envelope and persist identity version/hash alongside the request hash. The key namespace must be scoped or the persisted identity comparison must reject a different principal/scope/command/aggregate using the same key.

### WP-D6 — Authorization-before-replay is not enforced in SQL

**D6-001 — Movement RPC replay precedes actor/profile/scope validation (CRITICAL).**
- In `20260927123000_mta_transactional_movement_v1.sql`, `mta_internal.execute_movement_transaction` first locks and reads `mta_internal.idempotency_keys`; when a matching key/hash exists and response is populated, it returns the stored response.
- Only after the replay branch does the function lock and validate active profile, write role, detainee existence/status, and active membership scope.
- The Edge API passes `p_actor_user_id`, but the movement request hash is derived from method/resource/body and does not bind that actor.
- Result: a request reusing an existing key and matching payload can reach the replay return before the SQL function validates that the current actor remains authorized for that detainee/scope. A different authenticated actor with the same key and payload is also not distinguished by the current request hash.

**D6-002 — Generic mutation RPC replay precedes actor validation (CRITICAL).**
- In `20260930143000_mta_master_block_room_mutation_allowlist_v1.sql`, `mta_internal.execute_idempotent_mutation` returns a populated response for a matching key/hash before parsing `p_audit.actorUserId` and before any actor/profile/scope authorization.
- The API performs some authorization before the RPC, but SQL is a service-role boundary and currently trusts the supplied audit actor for evidence rather than validating that actor inside the transaction. Replays must be safe at the durable boundary, not merely at one HTTP route.

**Required design:** resolve and lock active actor/profile plus current resource scope/permission before any replay response is returned. Compare the persisted identity envelope (principal, scope, command, aggregate, request hash, key) before returning replay. A mismatch must fail closed. The transaction must re-check authorization even for replays.

### WP-D5 — Response snapshot helper is not persisted

**D5-001 — Durable replay stores only JSONB response, not the WP-D3 snapshot contract (HIGH).**
- `mta_internal.idempotency_keys` stores `request_hash`, `status`, `response jsonb`, and timestamps.
- Movement and generic mutation functions persist a JSONB domain result in `response`; the API reconstructs HTTP status from `replayed` and route method (e.g. 201 vs 200).
- `idempotency-response-snapshot.ts` captures schema version, HTTP status, content type, body, fingerprint, and commit timestamp, but the inspected Edge API and SQL migrations do not use it.
- Exact original HTTP response replay is therefore not established. Current behavior reconstructs a response from stored domain JSON.

**Required design:** define a versioned durable response envelope (or a carefully specified domain-response contract) and make persistence atomic with mutation, audit, outbox, and idempotency state. Do not claim exact HTTP replay until status/content-type/body semantics are stored and verified.

### WP-D7 — Mutation route inventory and bypass review

| Route / path | Current source behavior | Idempotency / authorization observation |
|---|---|---|
| `POST /detainee-notes` | Dedicated `mta_create_detainee_note_transaction` RPC | Requires Idempotency-Key; request hash includes actor; route checks target membership before RPC. SQL-side authorization and replay ordering still require separate function review. |
| `POST /backup-restore` | `mta_restore_backup_transaction` RPC | No Idempotency-Key header admission at route; route performs OWNER check and restore validation. Edge API still inserts `BACKUP_RESTORE` audit after RPC success, so duplicate audit remains in this branch unless the RPC is proven not to write it. |
| `POST /movements` with `MOVE_DETAINEE` | Dedicated movement transaction RPC | Requires key via common write admission; hash omits actor/scope; SQL replay precedes actor/scope validation. |
| Generic `POST/PATCH/DELETE` | Dedicated `mta_execute_idempotent_mutation` RPC | Requires key; API authorization precedes RPC for this path, but durable RPC replay precedes SQL actor validation; hash omits actor/scope. |
| `blocks/rooms PATCH/DELETE` | Explicitly rejected; dedicated command required | Positive fail-closed guard. |
| `detainees DELETE` | Explicitly rejected; archive-only lifecycle | Positive fail-closed guard. |
| Protected `movements/placements/leaves/documents` generic writes | Explicitly rejected; canonical command required | Positive fail-closed guard. |
| Admin config, AI config, user admin, password reset, profile update | Direct multi-step Supabase admin/table operations | Not covered by generic idempotency transaction; atomic mutation+audit and replay contracts remain separate findings. |
| Backup creation | Reads multiple tables and builds manifest | Not a mutation route; consistent snapshot and completeness remain WP-B blockers. |

### D7-001 — Restore audit ownership remains ambiguous / duplicate write present (HIGH).
The inspected Edge API still performs an explicit `mta_audit_events.insert(BACKUP_RESTORE)` after successful `mta_restore_backup_transaction`. PR #341's single-audit source fix is not present in this PR #343 head. Before integrating the fix, inspect the restore SQL function to establish whether it already inserts the canonical audit event. Do not remove either side based only on assumptions.

### D7-002 — Multiple direct administrative mutation paths remain outside canonical mutation boundary (HIGH).
Admin user provisioning/reset/update, profile update/password change, admin-config update, and AI-config/secret update use direct Auth/table/RPC operations and separate audit inserts. These need a separate route-level atomicity/idempotency inventory; they must not be silently treated as covered by generic mutation RPC.

## Remediation sequence (source/design only under current freeze)

1. Specify server-resolved actor/scope/aggregate identity and a durable uniqueness namespace.
2. Update movement and generic mutation SQL design so authorization and identity comparison precede replay return.
3. Define versioned response persistence and compatibility handling for existing `response jsonb` rows.
4. Review `mta_create_detainee_note_transaction` and `mta_restore_backup_transaction` for the same replay-before-authorization pattern and audit ownership.
5. Resolve restore audit ownership with the PR #341 patch only after confirming the SQL function's audit behavior.
6. Inventory direct administrative mutation paths and decide which require dedicated transaction RPCs.
7. Only after reviewed design and explicit authorization: prepare isolated migration branch, tests, and controlled non-production runtime verification. No migration application or production action is authorized by this document.

## Evidence boundary and status

- Source inspected at the exact PR #343 head stated above.
- No live database introspection, deployed-function comparison, RLS execution, or production request replay was performed.
- The nine PR #343 GitHub Actions workflows later completed successfully on this head; that CI result validates configured workflow checks only and does not close the source findings or establish production readiness.
- Production readiness remains NO-GO; migration freeze and production write gate remain unchanged.
