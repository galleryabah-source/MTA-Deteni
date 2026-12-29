# MTA DETENI — WP-C Storage Security Forensic & Remediation Record

Date: 2026-12-29  
Baseline: `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
Execution branch: `fix/p99-storage-key-validation-2026-12-29`  
Status: SOURCE VALIDATION HARDENED / STORAGE POLICY REMEDIATION BLOCKED BY MIGRATION FREEZE / PRODUCTION NO-GO

## 1. Scope and evidence boundary

This review inspects repository source and test contracts only. It does not query deployed Supabase Storage policies, bucket configuration, stored objects, or production credentials. Therefore no claim is made about the current live bucket state.

## 2. Confirmed source findings

### STO-001 — broad binary-object role policy

Migration `20260921070000_mta_production_auth_rbac_v1.sql` defines direct authenticated read access to bucket `mta-deteni-private` for roles OWNER, ADMIN, EDITOR, REVIEWER, and AUDITOR. Insert/update/delete are also role-and-bucket based. These predicates do not join the object to `mta_storage_objects` / `mta_documents`, and do not evaluate scope, classification, purpose, or object lifecycle state.

### STO-002 — metadata and binary policy diverge

Migration `20260923040000_mta_document_storage_read_hardening.sql` narrows metadata SELECT for EDITOR/REVIEWER to documents created by the current user, while the binary-object policy above remains role/bucket based in repository source. Metadata visibility therefore does not prove binary access is equally constrained.

### STO-003 — application storage adapter not implemented

`src/application/private-storage-contract.ts` defines a contract and immutable object value validation, but no concrete provider adapter or server-authorized upload/download endpoint was found in the inspected source tree. GitHub code-search results for `storage.from` and `createSignedUrl` were empty; this is supporting evidence only, not proof about deployed infrastructure.

### STO-004 — storage object value validation was permissive

The previous validator accepted arbitrary storage keys, weak/non-SHA256 fingerprints, loosely formed content types, zero-byte objects, and unvalidated timestamps. That allowed malformed or traversal-like keys into the application contract.

## 3. Source remediation included in this branch

The application contract now:
- validates object IDs against a bounded opaque identifier format;
- rejects absolute paths, backslashes, control characters, empty path segments, dot segments, and repeatedly URL-encoded traversal;
- requires a 64-character hexadecimal SHA-256 fingerprint;
- validates MIME type syntax;
- requires a positive safe-integer byte size;
- validates timezone-qualified ISO timestamps;
- validates both existing and candidate objects before replay comparison.

Tests cover valid immutable objects, invalid IDs/classification/size, traversal variants, checksum/MIME/timestamp validation, and replay identity/content drift.

These changes harden the application value boundary only. They do not implement storage authorization, a provider adapter, quarantine, signed URL issuance, malware scanning, object retention, or database/storage reconciliation.

## 4. Controls deliberately not changed

- No SQL migration was added or applied.
- No existing Storage policy was dropped or replaced.
- No bucket visibility, credentials, Auth, or production settings were changed.
- No direct browser storage access was enabled.
- No production write gate was changed.
- No merge to main was performed.

## 5. Required follow-up gates

1. Obtain authorized read-only deployed catalog evidence for bucket privacy and effective `storage.objects` policies.
2. Approve a scope/classification/object-state authorization model for binary objects.
3. Lift migration freeze through explicit owner authorization before preparing any policy migration.
4. Implement a server-side storage adapter and authenticated object-ID-only endpoints; no client-supplied storage key.
5. Add quarantine, MIME/signature validation, checksum verification, immutable replacement, short-lived object-specific download grants, canonical audit, and reconciliation.
6. Add non-production integration tests proving direct PostgREST/Storage denial and authorized server-mediated access.
7. Keep P9.9 and production readiness NO-GO until all gates pass.

## 6. Acceptance

This branch is a bounded source hardening change, not P9.9 completion. CI and integration results must be read from GitHub Actions after the branch/PR triggers them. No certification is inferred from these source changes.

## 7. CI environment finding discovered during PR verification

The PR triggered the browser regression and browser E2E workflows on the GitHub `ubuntu-latest` image, which resolved to Ubuntu 26.04. Their Playwright 1.55.0 setup failed before browser tests ran with: `Playwright does not support chromium on ubuntu26.04-x64`. This is a runner/toolchain compatibility failure, not an application assertion failure.

The browser jobs in `.github/workflows/mta-device-regression.yml` and `.github/workflows/mta-e2e-journey-certification.yml` are pinned to `ubuntu-24.04` in this branch to restore a supported deterministic runner for the pinned Playwright version. Browser regression/E2E must rerun and complete before their gates can be considered green. Other workflows retain their existing runner configuration.
