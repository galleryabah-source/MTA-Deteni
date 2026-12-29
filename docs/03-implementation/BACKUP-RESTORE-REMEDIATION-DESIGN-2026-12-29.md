# MTA DETENI — Backup / Restore Remediation Design
Date: 2026-12-29
Status: DESIGN ONLY — P0 HOLD
Baseline: main @ 27e194071b0980135504f363fad2f4a10834e6a1

## 1. Purpose and non-goals

Define a safe, testable design for backup and disaster recovery without weakening audit immutability, bypassing authorization, or making destructive production changes.

This document is not an implementation approval. It does not authorize DDL/DML, migration execution, restore, production deployment, or data export. Migration freeze remains active.

## 2. Confirmed source-level blockers

1. The restore RPC deletes \`public.mta_audit_events\`, while the audit hash-chain migration installs immutable UPDATE and DELETE triggers. The DELETE is rejected and the enclosing transaction rolls back.
2. The restore RPC searches for an existing successful restore in the audit table before checking actor authorization and scope membership. Replay must not disclose a previous restore result to an unauthorized actor.
3. The Edge Function appends a second successful \`BACKUP_RESTORE\` event after the RPC already inserts one. This can duplicate the restore event.
4. Backup export uses role-only OWNER/ADMIN authorization and unfiltered \`.select("*")\` over eight roots. It does not enforce exact active scope membership, paginate, or establish a consistent database snapshot.
5. The manifest scope count is derived using a 1,000-row limit, so it cannot certify complete scope enumeration.
6. Health and activity records are absent from the eight exported/restored roots.
7. Restore deletes global domain roots, rather than applying a validated scope-bound restore plan. A single-scope manifest check does not by itself make the destructive SQL scope-local.

## 3. Authorization contract

All backup and restore operations must satisfy the complete authorization tuple:

\`active profile + capability/role + active exact scope membership + requested operation + resource scope + state policy\`

- OWNER and ADMIN are not global-scope principals.
- Resolve the canonical scope from persisted resources and verify the actor's active membership for that exact scope.
- Never trust a client-supplied scope identifier as the authority source.
- Authorize before idempotency/replay lookup or any response that can reveal prior operation state.
- Restore must require a dedicated restore capability and explicit scope boundary. Role membership alone is insufficient.
- Cross-scope or all-scope backup/restore requires a separately specified, approved capability and explicit scope enumeration.

## 4. Backup creation contract

### 4.1 Consistent snapshot
- Capture a single database-consistent snapshot. Independent HTTP reads of each table are not a consistent backup.
- Preferred implementation: a controlled server-side PostgreSQL operation using a single repeatable-read transaction, with deterministic scope filtering and bounded output.
- For datasets too large for one transactional JSON response, use a database-native backup artifact (e.g. managed physical/logical backup) with a documented snapshot identifier and integrity manifest. Do not simulate consistency by sequential uncoordinated pagination.
- Define size limits, pagination/snapshot semantics, cancellation, timeout, and partial-artifact cleanup.

### 4.2 Required data inventory
Create and maintain an explicit inventory covering all domain tables and dependencies, including at minimum:
- detainees, blocks, rooms, placements, movements, leaves, documents;
- activity notes and health records;
- audit evidence and audit-chain verification metadata;
- outbox/idempotency state where required to preserve transaction and replay semantics;
- scope and required reference/master data.
Each table must declare whether it is included, excluded with rationale, or independently recoverable. No silent omission.

### 4.3 Manifest
Manifest must contain:
- schema/version and backup identifier;
- exact scope IDs and scope count derived from the complete snapshot;
- source database/runtime identity and snapshot timestamp;
- inventory version and per-root row counts;
- cryptographic payload/artifact fingerprint;
- audit-chain tail hash and chain epoch identifier, where applicable;
- creation status and provenance.
A capped count or role claim is not proof of completeness.

## 5. Restore contract

### 5.1 Preserve audit immutability
- Never disable or bypass immutable audit UPDATE/DELETE triggers.
- Never delete the live audit history as part of ordinary restore.
- A successful restore must append exactly one canonical restore event in the same atomic transaction as the domain restore, where transaction architecture permits.
- Remove the duplicate post-RPC audit insertion from the Edge Function.
- For historical audit recovery, use a separately verified archival segment or a formally versioned audit-chain epoch design. Do not insert old events into the live chain without a proven ordering, predecessor, and hash-validation protocol.
- A recovery marker must identify the backup fingerprint, source chain tail, target chain epoch, actor, exact scope, and restore operation.

### 5.2 Atomicity and blast-radius control
- Validate manifest, fingerprint, schema, inventory, exact scope, foreign-key graph, and cardinality before mutation.
- Stage and validate the payload before touching canonical tables.
- Restore only the explicitly authorized scope; do not issue global unfiltered DELETE statements.
- Define deterministic conflict behavior for existing rows and preserve referential integrity.
- Perform the final apply atomically. Any failure must roll back all domain changes and leave audit history intact.
- Require a pre-restore safety checkpoint and a tested rollback/recovery procedure.

### 5.3 Idempotency
- Authorize actor and exact scope first.
- Use a dedicated restore-operation ledger with a unique backup/scope/request identity and request hash, protected by a database uniqueness constraint and transaction lock.
- Same authorized request returns the recorded result without repeating mutations.
- Changed payload/request hash for an existing identity returns a conflict.
- Do not use the audit table as the pre-authorization idempotency lookup.

## 6. Required verification

Before implementation can leave HOLD:
1. PostgreSQL integration test proves audit immutable UPDATE/DELETE still reject.
2. Restore integration test proves audit rows are not deleted or rewritten.
3. Exactly-one restore audit event test (including replay).
4. Unauthorized actor cannot learn replay status or restore metadata.
5. OWNER/ADMIN without exact active scope membership are denied.
6. Cross-scope export and restore are denied.
7. Snapshot consistency test with concurrent writes.
8. Complete inventory test includes health/activity and all declared dependencies.
9. Partial failure test proves atomic rollback and no partial domain restore.
10. Idempotency concurrency test proves one apply and stable replay.
11. Synthetic backup/restore drill with measured RPO/RTO and artifact integrity.
12. Independent review of restore SQL, RLS interaction, ACLs, and audit-chain continuity.

## 7. Delivery sequence

- Stage A — inventory and authorization contract (read-only source review).
- Stage B — design and threat-model approval.
- Stage C — implementation in isolated feature branch, no migration execution.
- Stage D — disposable PostgreSQL integration tests using synthetic fixtures.
- Stage E — full CI, backup integrity, audit-chain, RPO/RTO, and failure-injection evidence.
- Stage F — independent review and explicit governance approval.
- Stage G — only after separate authorization, controlled staging rehearsal.
- Production execution remains a separate approval decision.

## 8. Current decision

P0 HOLD. Existing restore path is not certified. Migration freeze remains TRUE. Production writes remain OFF. No migration, restore, production deployment, or real-data export was performed in this work.
