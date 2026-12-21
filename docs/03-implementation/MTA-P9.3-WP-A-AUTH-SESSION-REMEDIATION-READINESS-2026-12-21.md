# P9.3 WP-A — Authentication & Session Remediation Readiness Review

**Date:** 2026-12-21  
**Branch:** `fix/p93-auth-session-remediation-design-2026-12-21`  
**Base:** `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
**Status:** SOURCE REVALIDATION COMPLETE — IMPLEMENTATION BLOCKED ON DESIGN / ENVIRONMENT GATES  
**Runtime changes:** NONE  
**SQL / migration changes:** NONE  
**Production changes:** NONE

## 1. Executive disposition

WP-A has been revalidated against the current repository source. P93-A01 through P93-A05 remain open at source level. No runtime patch is made in this work package because the credential lifecycle crosses Supabase Auth, profile state, PostgreSQL RLS, and immutable audit. A partial handler-only patch would leave a split-brain credential state and would not satisfy the forensic acceptance contract.

The implementation must not invent an Admin API that revokes another user's sessions using only a target user ID. It must also distinguish refresh-session revocation from immediate rejection of an already-issued access JWT.

## 2. Current source evidence

| Surface | Current source observation | Disposition |
|---|---|---|
| Edge forced-change guard | `mta-api` checks `profile.must_change_password` and returns HTTP 428 after the self-service `/me` branch | Useful Edge guard; does not prove direct PostgREST/RLS enforcement |
| Private role helper | `private.mta_current_role()` was moved to private schema and receives a fixed empty search_path, but source helper does not include the forced-change predicate | P93-A01 OPEN; migration required |
| Admin reset | Updates target Auth password and profile flag; does not invoke a documented target-user revocation operation; audit failure only warns; response claims `sessionRevoked:true` | P93-A02 / P93-A05 OPEN |
| Self-service change | Changes Auth password, updates profile state, calls `supabase.auth.signOut({scope:"global"}).catch(()=>{})`, ignores revocation and audit results, returns `sessionRevoked:true` | P93-A04 / P93-A05 OPEN |
| Login | Preserves generic `INVALID_LOGIN`; no distributed limiter or durable login event writer is visible in `mta-login` | P93-A03 OPEN |
| SDK dependency | `supabase/functions/mta-api/deno.json` imports `https://esm.sh/@supabase/supabase-js@2`; no repository `deno.lock` was found in the inspected root/function locations | Exact SDK patch version is not pinned by this source; verify resolved deployment dependency before implementation |

Source identities:
- `supabase/functions/mta-api/index.ts` blob `247cc355a1eedd335493a5b727cd7752db9b68d1`
- `supabase/functions/mta-login/index.ts` blob `b7a5f65b8500204e050f474097af81b781ad9795`
- `supabase/functions/mta-api/deno.json` blob `2cc4cc9318684bfcfe829f18922abf159b6e185d`
- `supabase/migrations/20260921061400_mta_production_auth_rbac_v1_2_private_helper.sql` blob `860cf007fedccbbc05887df922377f315db1a7c1`
- `supabase/migrations/20260921070000_mta_production_auth_rbac_v1.sql` blob `6daf67bd536ce4ab5b6c754ee3d6ddec78414799`

## 3. Session semantics — mandatory correction

The existing P9.3 session addendum records the relevant Supabase behavior:

1. Global sign-out revokes refresh tokens/sessions; it does not, by itself, prove immediate invalidation of already-issued access JWTs.
2. Access JWTs may remain valid until expiry unless the application authorization boundary performs an additional session-validity check.
3. The documented JavaScript Admin `signOut` contract must not be treated as an undocumented `admin.signOut(targetUserId)` API. The supported Admin API semantics and pinned SDK version must be verified before coding.
4. If immediate old-access-token denial is required, the check must be enforced consistently at both Edge API and direct PostgREST/RLS boundaries. Browser-only enforcement is insufficient.

Therefore the API must not expose one ambiguous `sessionRevoked` boolean. The eventual response contract should distinguish at least:
- refresh-session revocation status;
- old access-token policy (immediate application denial versus validity until JWT expiry);
- operation status (completed / pending reconciliation / failed);
- verification timestamp or evidence reference.

These are design fields only; no current API response contract is changed here.

## 4. Credential lifecycle — required saga

Auth Admin mutations and PostgreSQL updates cannot be treated as one ACID transaction. Implement only after a durable, idempotent operation state is approved.

Required sequence:

`REQUESTED -> AUTH_UPDATED -> PROFILE_UPDATED -> REVOCATION_PENDING -> REVOCATION_VERIFIED -> AUDIT_COMMITTED -> COMPLETED`

Any failure after Auth mutation must enter `RECONCILIATION_REQUIRED`; it must not be hidden by a warning followed by a success response.

Required invariants:
- stable operation ID and idempotency identity;
- retries resume the same operation and never mint a second temporary credential for the same operation;
- no plaintext password or token in logs, audit metadata, or durable operation records;
- no temporary credential handoff until the approved completion/recovery contract allows it;
- exactly one canonical audit completion event per operation;
- `COMPLETED` only after all required postconditions and durable audit evidence are confirmed.

### Required route-level outcomes

**Administrative reset**
- Verify target role, active state, and operator authorization before credential mutation.
- Do not return temporary credential or success if the operation is pending reconciliation.
- Verify a documented mechanism for target-session revocation; do not assume a target user ID can be passed to Admin sign-out.
- Ensure old access tokens are rejected at the selected authorization boundary if immediate revocation is a requirement.

**Self-service password change**
- Preserve current-password verification, minimum password policy, confirmation, and no-password-reuse checks.
- Treat Auth password update, profile forced-change flag update, revocation, and audit as separate saga steps.
- Do not clear the forced-change flag until the chosen recovery policy says the credential workflow is safely complete.
- Do not claim revocation when the call failed or was not verified.

## 5. P93-A01 — database-boundary forced-change control

A future migration design must:
- update the canonical private authorization helper to return no operational role/permission when profile is missing, inactive, or `must_change_password=true`;
- inventory every policy that depends on role helpers, including `public` and `storage`;
- preserve a narrowly scoped self-service credential-change route without granting broad operational table access;
- retain SECURITY DEFINER ownership review, fixed search_path, least-privilege grants, and no caller-supplied user identity;
- prove both positive normal-user access and negative forced-change direct PostgREST access.

**Migration freeze remains active.** No migration file is created or applied in this WP-A readiness branch.

## 6. P93-A03 — login throttling and audit

Preserve the existing generic `INVALID_LOGIN` behavior and NIP validation. Before implementation, define:
- shared/distributed limiter technology and availability characteristics;
- account-key digest and trusted network-signal strategy;
- progressive thresholds, windows, cooldown, and recovery behavior;
- audit outage policy for login success/failure/throttle;
- privacy-safe events `LOGIN_SUCCESS`, `LOGIN_FAILURE`, `LOGIN_THROTTLED`.

Never log NIP/password, access/refresh token, Authorization header, or raw request body. In-memory per-isolate counters are not sufficient evidence of a distributed limit.

## 7. Required acceptance tests

| Test ID | Scenario | Required result |
|---|---|---|
| DB-AUTH-01 | Forced-change account reads protected table through direct PostgREST | Denied |
| DB-AUTH-02 | Forced-change account writes protected table through direct PostgREST | Denied |
| DB-AUTH-03 | Forced-change account uses approved self-service path | Only narrow credential path allowed |
| DB-AUTH-04 | Inactive/missing profile | Denied |
| DB-AUTH-05 | Normal scoped account | Existing permitted access preserved |
| SESSION-01 | Reset target with multiple active sessions | Documented refresh-session revocation confirmed |
| SESSION-02 | Previously issued access JWT used after reset | Result matches explicit access-token policy |
| SESSION-03 | Previously issued refresh token | Rejected after revocation |
| SESSION-04 | Revocation API failure | No completed state or false success |
| SESSION-05 | Profile update fails after Auth mutation | Durable reconciliation required |
| SESSION-06 | Retry with same idempotency key | Same operation, no second reset/secret |
| AUD-CRED-01 | Audit persistence failure | Operation remains incomplete/reconcilable |
| LOGIN-01 | Unknown NIP and bad password | Same generic response |
| LOGIN-02 | Failures across independent Edge instances | Shared limiter applies |
| LOGIN-03 | Auth event persistence | Durable safe event, no secret material |
| LOGIN-04 | Audit/limiter outage | Explicit approved fail-safe behavior |

Static source assertions alone do not satisfy these tests. Direct PostgREST and old-token tests require an isolated authorized Supabase/Auth environment.

## 8. Decisions and external prerequisites

The following gates must be resolved before runtime implementation:

1. **Access JWT revocation policy:** immediate application-side denial or explicit residual JWT validity window. Security recommendation: immediate denial for sensitive MTA DETENI operational endpoints.
2. **Supported target-session revocation mechanism:** verify current Supabase API and the exact resolved SDK version. The current import uses a floating major version and no inspected lockfile pins the patch release.
3. **Temporary credential delivery:** retain one-time credential response or move to a short-lived recovery/set-password flow. Security recommendation: prefer a one-time recovery flow and never persist plaintext credentials.
4. **Audit outage behavior:** privileged credential operations must not be reported complete without durable audit evidence.
5. **Login throttle policy:** thresholds, cooldown, account/network dimensions, and recovery.
6. **RLS migration authorization:** migration design may be prepared only after helper/policy inventory and must remain unapplied under the freeze.
7. **Authorized non-production environment:** needed for real Auth, old-token, refresh-token, and direct PostgREST tests. No production credentials or configuration changes are requested.

## 9. Positive controls to preserve

- NIP login remains the single canonical login path.
- Generic `INVALID_LOGIN` response remains consistent to reduce account enumeration.
- No browser-side second authentication/provisioning path.
- Missing/inactive profiles remain denied.
- Edge forced-change gate remains in place while the database boundary is designed.
- Self-service password verification and current password checks remain.
- Admin/OWNER role restrictions on password reset remain.
- No credentials in audit metadata or observability logs.
- Production write gate remains OFF; AI remains OFF.
- No weakening of RLS, scope authorization, idempotency, audit immutability, or canonical lifecycle.

## 10. Exit status

- Source revalidation: COMPLETE for inspected files.
- Runtime remediation: NOT STARTED.
- RLS migration design: BLOCKED pending full policy inventory and owner approval.
- Auth session integration tests: BLOCKED pending authorized isolated environment and pinned SDK semantics.
- P9.3 certification: NOT CERTIFIED.
- Production readiness: NO-GO.

**No source runtime, SQL, Auth configuration, Storage configuration, database state, secrets, or deployment were changed by this review.**
