# WP-B — Backup & Recovery Remediation Readiness Review

**Date:** 2026-12-21  
**Branch:** `fix/backup-recovery-remediation-design-2026-12-21`  
**Base:** `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`  
**Status:** SOURCE FORENSIC REVALIDATION COMPLETE — IMPLEMENTATION BLOCKED  
**Runtime / SQL changes:** NONE  
**Restore operation:** NOT PROVISIONED / FAIL-CLOSED  
**Migration freeze:** ON

## 1. Executive result

The current backup/restore implementation is not yet a complete, internally consistent disaster-recovery mechanism for the current MTA DETENI domain model.

Five source-level defects are reconfirmed:

1. Backup reads multiple tables independently and concurrently, so it does not establish one consistent database snapshot.
2. Reads use unpaginated `select("*")`, so completeness is not demonstrated and API row limits may truncate exported data.
3. Activity notes and health records are absent from both backup and restore roots despite being part of the current domain model.
4. Restore SQL deletes the immutable audit ledger even though the audit migration installs BEFORE UPDATE and BEFORE DELETE triggers that always raise `AUDIT_IMMUTABLE_HISTORY`. If those triggers are present, the restore transaction fails and rolls back.
5. The Edge API inserts a second `BACKUP_RESTORE` success event after the restore RPC already inserts one. The Edge insert result is ignored; replay also reaches the Edge insert, so audit cardinality is not exactly once.

The restore operation remains fail-closed until its database function is provisioned. This is a positive safety control and must be preserved. No attempt was made to provision it or execute restore.

## 2. Source evidence

| Source | Blob SHA | Relevant observation |
|---|---|---|
| `supabase/functions/mta-api/index.ts` | `247cc355a1eedd335493a5b727cd7752db9b68d1` | Backup uses parallel, unpaginated reads of eight roots; restore API validates those same eight roots and appends an extra audit event |
| `supabase/operations/mta_backup_restore_transaction_v1.sql` | `b8934ab561886f1c636eac65f42dbaab814e201c` | Restore deletes domain rows and audit ledger, restores eight roots, then appends a restore audit event |
| `supabase/migrations/20260923041000_mta_audit_hash_chain_v1.sql` | `6009cdad54ac3b9870bf05c24eb60c8285baae75` | BEFORE UPDATE and BEFORE DELETE audit triggers raise `AUDIT_IMMUTABLE_HISTORY` |
| `supabase/migrations/20261013090000_mta_detainee_activity_health_records_v1.sql` | `2d697715919001ba90253fcfc028f05aa41f95df` | Creates activity-note and health-record tables |
| `test/server-side-backup-restore-contract.test.mjs` | `1676585252b52728ac00af01d0d0acc9f12cc31b` | Static source-contract assertions; not proof of snapshot consistency, complete pagination, or restore behavior under real triggers |

### 2.1 Backup export path

Current source reads:
- `mta_detainees`
- `mta_blocks`
- `mta_rooms`
- `mta_movements`
- `mta_placements`
- `mta_leaves`
- `mta_documents`
- `mta_audit_events`

The implementation issues `Promise.all(names.map(... admin.from(table).select("*")))`. Each REST query is independent. There is no common PostgreSQL snapshot, explicit page loop, expected-versus-observed row count, continuation token, or per-table completeness assertion.

The scope count query uses `select("id").limit(1000)`. It does not prove that the full scope table was counted if the table exceeds that limit, nor does the manifest establish that every exported row belongs to the intended scope.

A SHA-256 fingerprint protects the returned payload against later alteration; it does not establish that the payload was complete or read from one consistent database state.

### 2.2 Domain coverage

The activity/health migration creates:
- `public.mta_detainee_activity_notes`
- `public.mta_detainee_health_records`

Both carry `scope_id` and `detainee_id`, and are written through a dedicated transactional RPC with audit/outbox/idempotency controls. Neither table appears in the current backup export roots or restore SQL roots.

These records are sensitive operational/health data. They must not be omitted from a backup advertised as complete for the current domain model. Inclusion must preserve least privilege, classification, integrity, and approved retention.

### 2.3 Audit immutability conflict

The audit hash-chain migration defines `private.mta_audit_immutable()` to raise `AUDIT_IMMUTABLE_HISTORY`, with BEFORE UPDATE and BEFORE DELETE triggers on `public.mta_audit_events`.

The restore SQL includes:
`delete from public.mta_audit_events;`

The same SQL comment says audit triggers remain enabled. Therefore, if the immutable trigger is present, the DELETE raises and the restore transaction rolls back. Do not solve this by disabling/dropping the trigger or by weakening audit immutability.

### 2.4 Duplicate restore event

The restore RPC inserts a `BACKUP_RESTORE` SUCCESS event inside its transaction. After RPC success, the Edge API inserts another event with the same action/resource/backup ID. It does not check the result of that second insert and returns success.

When the RPC reports replay, the Edge handler still executes the second insert. This violates the one-canonical-event expectation and creates audit duplication risk.

### 2.5 Current safety boundary

The repository status records that the SQL operation is deliberately not applied automatically under the migration/governance freeze and restore is fail-closed until the transactional function is provisioned.

Preserve that behavior. A static contract test passing is not permission to provision or execute the restore function.

## 3. Required target architecture

### 3.1 Backup must have a snapshot contract

Do not attempt to create a stable snapshot by issuing more parallel Supabase REST calls. A common snapshot requires a database-native boundary.

Preferred design candidates for evaluation:

**Option A — infrastructure-native backup/PITR**
- Use the database provider's supported physical/logical backup and point-in-time recovery process.
- Capture provider backup ID, timestamp, WAL/LSN or equivalent consistency metadata, retention, encryption, and verification result.
- Restore into an isolated target and run application-level integrity checks.
- This is the preferred full-disaster-recovery path if supported by the hosting plan and operational policy.

**Option B — database-native logical export**
- Execute all table reads under one explicit PostgreSQL REPEATABLE READ / read-only transaction or one server-side export operation with a well-defined snapshot.
- For large datasets, export in bounded chunks to a private staging destination with manifest/chunk checksums and a final completion marker.
- Do not expose an incomplete export as a valid backup.
- A single SQL/JSON RPC returning all rows may exceed response/memory limits; test realistic cardinality before selecting it.

The design must select one canonical production backup mechanism and clearly distinguish it from a portable application-level export.

### 3.2 Completeness contract

For each table/root, manifest must include:
- canonical table identity and schema version;
- snapshot/backup identity and snapshot timestamp;
- exact row count and page/chunk count;
- stable ordering key and continuation strategy;
- per-chunk checksum and final table checksum;
- exported scope identity and row-scope validation;
- explicit completion status.

A backup is valid only when all expected chunks are present, checksums match, row counts reconcile, and the snapshot identity is consistent. No silent partial export.

### 3.3 Audit ledger contract

The live audit ledger is append-only and immutable. A logical restore must not delete, update, or rewrite it.

Separate two use cases:

1. **Full database disaster recovery:** restore the database from a provider-native consistent backup/PITR point, preserving the audit ledger as part of the database recovery unit. Record recovery metadata outside or in the recovered ledger according to the provider-supported recovery runbook.
2. **Selective application-data restore:** restore only approved domain tables, preserve the current live audit ledger, and append one canonical restore event. Historical audit data contained in an imported backup must be treated as archived evidence, not blindly inserted into the current hash chain.

The design must never disable immutable triggers to make row-level restore succeed.

### 3.4 Exactly-once restore audit

The restore transaction must own the canonical success event. The Edge API must not append a second success event after RPC success.

Required properties:
- stable restore operation ID and request hash;
- advisory lock or equivalent idempotency serialization;
- one canonical audit event for a new successful restore;
- replay returns the original result and creates no additional event;
- failed/rolled-back restore creates no SUCCESS event;
- durable failure/reconciliation evidence is recorded through a separate safe boundary if needed.

### 3.5 Scope and sensitive domain coverage

- Include activity notes and health records in the approved backup model.
- Validate every row's scope against the manifest's canonical scope identity.
- Preserve FK order and immutable QR/identity semantics.
- Health-record data must retain classification, confidentiality, and access controls.
- Do not allow a single-scope manifest to be used to delete or overwrite unrelated scope data.
- Define whether restore is full-database, full-scope, or selected-resource. These are different operations and must not share ambiguous semantics.

## 4. Required implementation work packages

| WP | Work | Acceptance evidence |
|---|---|---|
| B1 | Select canonical backup strategy (provider PITR vs DB-native logical export) | Architecture decision record, provider capability evidence, operational owner |
| B2 | Snapshot and completeness contract | Stable snapshot, paginated/chunked export, row-count and checksum reconciliation |
| B3 | Expand approved domain coverage | Activity/health round-trip in isolated PostgreSQL/Supabase with scope/classification checks |
| B4 | Preserve immutable audit | Restore succeeds with immutable triggers enabled; no audit DELETE/UPDATE; chain verifies |
| B5 | Exactly-once restore audit | First restore yields one event; replay yields no extra event; failure yields no success event |
| B6 | Scope-safe restore semantics | Cross-scope payload, wrong-scope row, missing scope, and multi-scope negative tests |
| B7 | DR rehearsal | Isolated restore, application invariants, evidence manifest, operator sign-off, RPO/RTO observations |

## 5. Acceptance tests — minimum set

| Test ID | Scenario | Expected result |
|---|---|---|
| BACKUP-01 | Concurrent domain writes during export | Export remains one consistent snapshot or fails closed |
| BACKUP-02 | Table exceeds REST default row cap | All rows exported through explicit pagination/chunks |
| BACKUP-03 | Chunk missing or checksum mismatch | Backup marked invalid/incomplete |
| BACKUP-04 | Snapshot row count differs from observed rows | Backup rejected |
| BACKUP-05 | Activity notes and health records exist | Both included and reconciled |
| BACKUP-06 | Cross-scope row appears in export | Export rejected or explicitly partitioned by approved scope |
| RESTORE-01 | Immutable audit triggers enabled | Restore does not issue UPDATE/DELETE against audit ledger |
| RESTORE-02 | Restore fails midway | All domain changes roll back; no SUCCESS event |
| RESTORE-03 | Restore succeeds once | Exactly one canonical BACKUP_RESTORE event |
| RESTORE-04 | Same restore request replayed | Same result; zero additional success events |
| RESTORE-05 | Imported historical audit chain | Kept as archive evidence or verified by approved chain-import protocol; never blindly overwrite live ledger |
| RESTORE-06 | Activity/health round-trip | Counts, references, scope, classification, and integrity preserved |
| RESTORE-07 | Wrong-scope payload | Rejected before destructive operation |
| DR-01 | Full database PITR rehearsal | Application and audit invariants pass after restore |
| DR-02 | Backup retention/encryption/access | Evidence shows private, encrypted, retained, and least-privilege access |

Static regex/source tests are necessary but insufficient. PostgreSQL integration must execute the SQL against disposable schema/data with the immutable triggers installed.

## 6. Positive controls to preserve

- Restore remains OWNER-only at the Edge API boundary.
- Restore validates schema version and payload fingerprint.
- Restore uses a database transaction and advisory request locking.
- Restore RPC execution is service-role-only; anon/authenticated must remain denied.
- Restore is fail-closed when the transactional function is not provisioned.
- Audit history immutability triggers remain enabled.
- Backup/restore stays behind the global production write gate and independent release approval.
- Production data is not read, changed, or restored by this work package.

## 7. Non-actions and blockers

This review does not:
- provision `mta_restore_backup_transaction`;
- apply or alter any migration or SQL operation;
- disable audit triggers;
- execute backup or restore against production;
- access production backup objects or sensitive health data;
- change storage, retention, encryption, or Supabase settings;
- deploy code;
- enable production writes.

Migration freeze remains ON. Production readiness remains NO-GO.

## 8. Exit status

- Source-level backup export review: COMPLETE.
- Restore transaction review: COMPLETE.
- Immutable audit conflict: CONFIRMED AT SOURCE.
- Activity/health backup omission: CONFIRMED AT SOURCE.
- Snapshot completeness: NOT PROVEN.
- Restore integration behavior: NOT VERIFIED.
- Runtime/production DR certification: NOT CERTIFIED.

**Disposition: WP-B REMEDIATION REQUIRED. Preserve fail-closed restore until all B1–B7 acceptance gates pass in an isolated environment and separate authorization is granted.**
