# MTA DETENI — Master Remediation Baseline v2

**Tanggal:** 2026-12-21  
**Branch:** `audit/remediation-baseline-v2-2026-12-21`  
**Baseline commit:** `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
**Mode:** remediation planning and evidence reconciliation; isolated branch  
**Status:** OPEN — NOT CERTIFIED

## 1. Tujuan dan aturan

Dokumen ini menjadi registry terpusat untuk menutup temuan audit MTA DETENI tanpa menghilangkan kontrol yang sudah berjalan. Registry ini bukan pernyataan bahwa temuan telah diperbaiki.

Ketentuan kerja yang tidak boleh dilanggar:

- `MIGRATION_FREEZE = TRUE`.
- `AI_ENABLED = FALSE`.
- Production write gate tetap OFF.
- Production readiness tetap NO-GO.
- Tidak ada deploy produksi, DDL/DML produksi, migration apply, atau perubahan Auth/Storage live.
- Tidak ada merge ke `main` tanpa persetujuan eksplisit pemilik.
- Perubahan hanya pada branch terisolasi dan harus melalui forensic diff, test, CI, serta review.
- Keputusan kebijakan yang belum disetujui tetap BLOCKED / OWNER_DECISION; tidak boleh diubah menjadi asumsi implementasi.

## 2. Baseline repository dan batas evidence

Baseline yang digunakan adalah commit `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`, yaitu base commit PR #337 pada saat baseline ini dibuat.

PR #337 (`audit/p93-auth-session-forensic-2026-11-03`) tetap merupakan draft dokumentasi forensik P9.3. PR tersebut bukan remediation implementation dan tidak boleh dianggap sebagai sertifikasi P9.3.

Sumber utama:
- `docs/03-implementation/MTA-MASTER-FORENSIC-AUDIT-01-MUTATION-SURFACE-2026-11-01.md`
- PR #337 — P9.3 Authentication & Session Forensic Audit
- `FEATURE_INVENTORY.md`
- `PROJECT_STATUS.md`
- `docs/03-implementation/P9.6-AUTHORIZATION-MATRIX.md`
- `docs/03-implementation/P9.6-CANONICAL-SCOPE-IDENTITY-SOURCE-OF-TRUTH-AUDIT.md`
- User-provided design contract `Pengerjaan V.01.txt` (design baseline; not proof of implementation).

Source-level findings, live catalog evidence, synthetic tests, controlled non-production evidence, and production runtime evidence must remain separate evidence classes. CI PASS does not by itself prove live database policy, deployed Storage policy, real-user authorization, or production readiness.

## 3. Status vocabulary

| Status | Meaning |
|---|---|
| OPEN | Finding is still present or not fully evaluated |
| REMEDIATED_AT_SOURCE | Source change exists; runtime/integration evidence may still be pending |
| TEST_PENDING | Remediation candidate exists; required regression evidence is not complete |
| RUNTIME_PENDING | Source/test evidence exists; real runtime verification is outstanding |
| BLOCKED_MIGRATION_FREEZE | Requires schema/policy migration or live database change |
| BLOCKED_ACCESS | Required authorized read-only environment access is unavailable |
| OWNER_DECISION | Requires explicit policy/product decision |
| VERIFIED_NONPROD | Acceptance evidence passed in controlled non-production only |
| CERTIFIED | All defined evidence layers and release gates passed; requires explicit certification record |

## 4. Preserve these positive controls

The following controls were identified in the master forensic audit and must remain intact during remediation:

1. `mta-api` validates bearer sessions through Supabase Auth and rejects missing/invalid sessions.
2. Missing or inactive profiles are denied.
3. Forced-password-change users are blocked from normal Edge API resources while the self-service `/me` path remains available.
4. Global production write gate fails closed when OFF.
5. Generic mutation requires `Idempotency-Key`.
6. Generic mutation authorizes before invoking the durable mutation RPC.
7. Protected lifecycle resources are deliberately excluded from generic mutation policy.
8. P9.7 mutation SQL enforces service-role boundary, operation/table allowlists, PK predicates for update/delete, and mandatory success audit in the transaction.
9. Movement uses a dedicated transactional command validating actor, role, scope, detainee, room state/capacity, and writes movement/placement/projection/audit/outbox/idempotency atomically.
10. Activity/health writes use a dedicated RPC with actor/scope/role/idempotency/audit/outbox checks.
11. Audit history has immutable update/delete triggers and a hash-chain verifier.
12. AI remains disabled; deterministic fallback and non-AI paths must remain usable.
13. Existing QR identity immutability, browser persistence restrictions, offline reconciliation protections, and device regression coverage must not be weakened.

A remediation is rejected if it bypasses these controls, replaces a canonical transaction with direct table writes, weakens RLS, adds browser-side production persistence, or introduces a second lifecycle/source of truth.

## 5. Unified finding registry

| Finding ID | Severity | Domain | Status at baseline | Required remediation / acceptance evidence | Release impact |
|---|---|---|---|---|---|
| AUTH-003 / P93-A01 | CRITICAL | Authentication / RLS | BLOCKED_MIGRATION_FREEZE | Design and test a database-boundary forced-password-change predicate; retain only narrow self-service password-change access; direct PostgREST positive/negative tests | P9.3 certification blocker |
| P93-A02 | CRITICAL | Password reset / sessions | OPEN | Rework reset as a recoverable saga; prove global target-session revocation; never return success claims before confirmation; old-token tests | P9.3 certification blocker |
| P93-A04 | HIGH | Self-service password change | OPEN | Inspect revocation result; do not swallow failure; define truthful pending/failure response and reconciliation behavior | P9.3 certification blocker |
| P93-A03 / AUTH-001 | HIGH | Login abuse controls | OPEN | Verify deployed edge/WAF rate limit for exact route; otherwise design durable shared limiter; multi-instance and distributed-source tests | Auth certification blocker |
| P93-A05 / AUD-002 | HIGH | Credential/auth audit | OPEN | Durable, privacy-safe auth event contract; failure-injection, replay, and no-secret assertions | Audit/auth certification blocker |
| AUTH-002 | HIGH | Browser session storage | OWNER_DECISION | Decide BFF/HttpOnly-cookie architecture or documented browser-session exception with CSP/XSS compensating controls; browser refresh/logout/cross-tab tests | P9.3/P12 blocker |
| AUTH-004 | MEDIUM | Identity provisioning | OWNER_DECISION | Decide whether legacy `admin-register` is deprecated or must route through canonical NIP provisioning; one-path test | Identity governance blocker |
| AUTHZ-002 | HIGH | Scope authorization | OWNER_DECISION | Choose explicit global OWNER/ADMIN/AUDITOR exception policy or mandatory active membership; align Edge API, RPC, RLS, P9.6 oracle and adversarial tests | Authorization certification blocker |
| SCOPE-001 | BLOCKER | Canonical scope | BLOCKED_ACCESS | Revalidate authoritative scope and memberships with authorized read-only access; no guessed/default scope; owner-approved provisioning manifest | Scoped production activation blocked |
| STO-001 | CRITICAL | Private Storage | BLOCKED_MIGRATION_FREEZE | Object-level authorization by actor/scope/resource/classification/state; short-lived object-specific grants; cross-scope/classification negative tests | Storage certification blocker |
| MUT-003 | HIGH | Admin/AI configuration | OPEN | Atomic transaction or durable saga/reconciliation for config mutation + audit; failure injection and replay tests | Admin integrity blocker |
| MUT-004 | CRITICAL | Backup snapshot | OPEN | Stable database snapshot, deterministic pagination, completeness/count reconciliation, snapshot identity; disposable PostgreSQL tests | Recovery certification blocker |
| MUT-005 | CRITICAL | Backup coverage | OPEN | Explicitly include activity notes and health records where approved; manifest and restore round-trip tests | Recovery certification blocker |
| MUT-006 | CRITICAL | Restore/audit immutability | OPEN | Preserve immutable audit history; define restore boundary without deleting ledger; disposable DB tests with immutable triggers | Recovery certification blocker |
| MUT-007 | HIGH | Restore audit duplication | OPEN | One canonical restore audit event across RPC/API/replay; correlation and idempotency tests | Recovery certification blocker |
| MUT-008 | HIGH | Domain lifecycle bypass | REMEDIATED_AT_SOURCE | Preserve PR #335 generic-write denial; implement/verify dedicated commands for placement, leave and document lifecycle; transaction UAT | Domain write activation blocked |
| MUT-009 | HIGH | Block/room invariants | REMEDIATED_AT_SOURCE | Preserve denial of unsafe generic updates; dedicated scoped master-data command and occupancy/capacity tests | Master data activation blocked |
| MUT-010 | HIGH | Detainee lifecycle | REMEDIATED_AT_SOURCE | Preserve archive semantics; no hard-delete regression; lifecycle and audit tests | Domain certification blocker |
| MUT-011 | HIGH | Idempotency boundary | OPEN | Bring route-specific mutation paths under shared idempotency or explicitly documented saga boundary; replay/concurrency tests | Mutation certification blocker |
| AUD-001 | HIGH | Audit sequence | OPEN | Resolve PostgreSQL sequence rollback semantics vs verifier continuity; transaction tests for commit/rollback/retry | Audit certification blocker |
| GOV-001 | MEDIUM | Production release gates | OPEN | Keep global emergency kill switch; add independent per-resource/action gates default OFF; prove isolation between domains | Production activation blocked |
| WP2.1.5 | HIGH | Migration provenance | BLOCKED_ACCESS | Reconcile 44 live migration entries vs 26 repository SQL files with source SHA/effect comparison; do not reconstruct missing migrations from live objects | Schema provenance blocker |

## 6. Migration provenance — separate controlled work package

The prior evidence records 44 live migration-history entries and 26 repository migration files. Four live migration names remain unresolved in the current provenance search:

1. `mta_ai_secure_configuration`
2. `mta_audit_service_role_read_insert_grant_v1`
3. `assign_initial_owner_admin_nip_v1`
4. `audit_initial_owner_admin_nip_assignment_v1`

Prepared read-only SQL comparison plan:
`docs/03-implementation/MTA-P9.3-WP2.1.4-READONLY-SQL-EFFECT-COMPARISON-PLAN-2026-11-12.md`

Prior read-only connection attempts failed with PostgreSQL password authentication error `28P01`. Do not repeat the same connection method, rotate credentials, change project settings, or use privileged mutation access as a workaround.

Allowed classifications:
- `EXACT_MATCH`
- `SAME_EFFECT_RECONSTRUCTED`
- `LIVE_ONLY`
- `REPO_ONLY`
- `UNRESOLVED`

No classification may be upgraded without authoritative repository source and corresponding live catalog/effect evidence.

## 7. Work-package execution order

### WP-A — Authentication/session correctness
- Keep PR #337 draft as forensic evidence.
- Separate source corrections that do not require migration from the RLS helper migration design.
- Implement explicit session revocation outcome handling only after the reset/self-service state machine and idempotent recovery contract are defined.
- Add deterministic tests for revocation success/failure, old-token behavior, forced-change access, and audit failure.
- No production Auth settings changes.

### WP-B — Backup/recovery integrity
- Inspect current backup and restore implementation plus SQL operation source.
- Define one consistent snapshot and completeness contract.
- Ensure audit history is not deleted during restore.
- Define exactly-once restore audit semantics under replay.
- Test in disposable PostgreSQL only; do not provision the operation in production.

### WP-C — Storage object authorization
- Map metadata authorization to binary object authorization.
- Preserve private bucket status.
- Design server-mediated download/upload boundary.
- Keep any policy migration unapplied during freeze.
- Test cross-scope, cross-classification, object-state, and role denials in disposable Supabase.

### WP-D — Domain transaction integrity
- Preserve PR #335 protections against unsafe generic mutation.
- Enumerate every remaining write route and map to one canonical command.
- Verify placement, leave, document, block/room, detainee lifecycle, and admin configuration transactions.
- Test idempotency, concurrency, rollback, audit, and outbox behavior.

### WP-E — Audit and governance
- Resolve sequence/verifier semantics with rollback tests.
- Add durable authentication and authorization-denial event contract.
- Retain global emergency kill switch and add per-resource/action gates default OFF.
- Keep owner policy decisions explicit.

### WP-F — Migration provenance and evidence
- Resume Q1–Q8 only when authorized read-only DB access is available.
- Complete the 44/26 matrix and unresolved-source investigation.
- Reconcile FEATURE_INVENTORY and FEATURE_REGISTRY without treating contract-only features as verified.
- Record CI, controlled runtime, and production runtime evidence separately.

## 8. Required evidence per remediation

Every remediation PR must include:

1. Finding IDs addressed and findings explicitly not addressed.
2. Before/after source evidence and exact commit SHA.
3. Threat/control explanation and proof positive controls remain intact.
4. Unit and static regression tests.
5. Disposable PostgreSQL/Supabase integration tests where database behavior is involved.
6. Failure injection, rollback, retry, replay, and concurrency tests where relevant.
7. CI run identifiers and result summaries.
8. Runtime evidence classified as synthetic, controlled non-production, or production.
9. Migration impact statement; any migration remains unapplied during freeze.
10. Release impact and remaining owner decisions.

## 9. Exit gates

This baseline is complete only when all findings have a disposition and evidence owner. The project is not production-ready until all critical authorization, storage, recovery, audit, transaction, scope, and provenance blockers are closed and separately certified.

**Current governance result: PRODUCTION NO-GO — unchanged.**  
**Current migration result: FROZEN — unchanged.**  
**Current AI result: OFF — unchanged.**  
**Current production write result: OFF — unchanged.**
