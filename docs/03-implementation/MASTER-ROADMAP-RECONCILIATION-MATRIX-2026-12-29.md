# MTA DETENI — Master Roadmap Reconciliation Matrix
Tanggal audit: 2026-12-29
Repository: galleryabah-source/MTA-Deteni
Baseline branch: main
Baseline SHA: 27e194071b0980135504f363fad2f4a10834e6a1
Status dokumen: AUDIT BASELINE / PROPOSED CONTROL REGISTER
Perubahan runtime/database/production: TIDAK ADA

## 1. Tujuan dan aturan penggunaan

Dokumen ini menyelaraskan:
- Master Blueprint v1.1;
- Master Roadmap v1.2 (D0–D10);
- Implementation Build Order v1.0;
- rancangan teknis Pengerjaan V.01 (P9.2–P9.13);
- PROJECT_STATUS.md;
- FEATURE_REGISTRY.md;
- FEATURE_INVENTORY.md;
- PR dan workflow evidence yang diperiksa pada 2026-12-29.

Dokumen ini bukan pengganti blueprint/roadmap. Dokumen ini adalah register rekonsiliasi untuk menunjukkan hubungan deliverable bisnis, fondasi teknis, implementasi, dan evidence.

Aturan:
1. Baseline kebenaran kode tetap branch main pada SHA di atas. Perubahan pada PR open/draft tidak dianggap telah diterapkan pada main.
2. Status fase hanya dapat dinaikkan setelah seluruh acceptance criteria dan gate evidence fase tersebut terpenuhi.
3. CI PASS pada PR tidak sama dengan merge, deployment, runtime verification, production authorization, atau UAT.
4. Desain/contract, source implementation, automated test, controlled runtime, UAT, dan production evidence harus dicatat terpisah.
5. Migration Freeze=TRUE, AI_ENABLED=FALSE, production write gate=OFF, synthetic data only, production access=NOT AUTHORIZED tetap berlaku sampai ada keputusan formal terpisah.
6. Tidak ada schema migration, production DDL/DML, deployment, merge, atau penggunaan data deteni nyata yang diotorisasi oleh dokumen ini.
7. Tidak boleh membuat persentase fase agregat tanpa bobot acceptance criteria yang disepakati dan evidence lengkap.

## 2. Status vocabulary

| Status | Makna |
|---|---|
| DOCUMENTED | Blueprint/contract/dokumen tersedia; bukan bukti implementasi. |
| IMPLEMENTED | Source capability ada; acceptance runtime belum tentu terpenuhi. |
| TESTED | Automated test/CI tersedia dan hasilnya dicatat untuk SHA tertentu. |
| CONTROLLED-NONPROD VERIFIED | Bukti runtime/integrasi pada environment disposable/synthetic sesuai ruang lingkup yang disebutkan. |
| UAT VERIFIED | Pengguna/aktor dan proses bisnis telah menerima hasil melalui UAT terdokumentasi. |
| PRODUCTION VERIFIED | Bukti produksi yang sah dan otorisasi governance tersedia. |
| PARTIAL | Sebagian deliverable ada, sebagian acceptance belum terbukti. |
| BLOCKED / NO-GO | Ada blocker atau gate belum dipenuhi. |
| NOT EVIDENCED | Evidence yang cukup belum ditemukan dalam sumber yang diperiksa. |

## 3. Master roadmap D0–D10 reconciliation

| Fase | Deliverable wajib dari Master Roadmap | Bukti repository yang ditemukan | Gap / acceptance yang belum terbukti | Status audit |
|---|---|---|---|---|
| D0 Governance & Discovery | Positioning PKP; AS-IS lintas RAP/PERKES/KAMTIB/TU/pimpinan; baseline KPI; authority/responsibility; legal/SOP; klasifikasi; stakeholder/process owner | Master Blueprint dan Roadmap mendefinisikan positioning, proses, aktor dan arah tata kelola | Bukti interview/validasi stakeholder, baseline KPI yang disetujui, legal/SOP sign-off, process-owner acceptance dan gate D0 formal belum ditautkan dalam evidence register | PARTIAL / NOT EVIDENCED |
| D1 Process, Data & Document Contract | TO-BE process; SOP/control points; data dictionary/lifecycle/provenance/retention; authority matrix; SoD; workflow; dua Document Contract; RBAC Permission Catalog dan Super Admin policy | Blueprint/Roadmap dan P9.6 authorization matrix memuat sebagian kontrak. Document dan RBAC requirements tercantum jelas di Roadmap | Approval formal seluruh process/data/authority/document/RBAC contract belum terbukti. Dua DOCX contract perlu diturunkan menjadi template/field/numbering/signature/version acceptance yang teruji | PARTIAL |
| D2 Architecture & Security Foundation | Target architecture/trust boundary; threat model; RBAC/ABAC; restricted PERKES boundary; RLS; auth/session; encryption; storage; audit; backup/DR; observability; scanning; CI security | P9 kernel, auth/RBAC, audit hash-chain, RLS/CI dan backup design sudah memiliki source/test lineage. PR #344–#353 berisi hardening lanjutan | Runtime database adapter composition, universal scope enforcement, complete export/restore, key/secret/storage controls, threat-model approval dan D2 sign-off harus direkonsiliasi | PARTIAL / SECURITY NO-GO |
| D3 Core Administration | Auth/users/roles/permissions; detainee master; document registry; block/room/bed; status history; timeline; provenance; completeness; restricted domain | Feature Registry/Inventory memuat detainee, user management, placement/room, detail/history, document capability dan tests | Production runtime verification, full field-level authorization, cross-scope regression, data provenance/completeness acceptance dan restricted PERKES UAT belum lengkap | IMPLEMENTED / CONTROLLED EVIDENCE PARTIAL |
| D4 Movement, Identification, Headcount & Temporary Exit | Movement ledger; placement transfer; headcount; QR; room list; temporary exit; purpose; approval; escort; departure/return; alerts/exceptions | Inventory memuat movement, placement, headcount, leave, escort, QR dan browser/domain regression. PR #349 memperbaiki replay authorization di branch | PR #349 belum merged; universal scope membership dan transactional consistency harus diverifikasi pada canonical main. End-to-end business acceptance untuk request→approval→letter→escort→return→result belum ditunjukkan lengkap | IMPLEMENTED / SECURITY GATE OPEN |
| D5 Document Engine — CORE MVP OUTPUT | DOCX Surat Izin Keluar Sementara dan DOCX Surat Tugas Pengawalan; controlled template; merge; version/effective date; validation; numbering/register; approval/signature; ID/hash; download audit; archive/history | Daily Guard Report renderer/lifecycle dan document capabilities tercatat dalam registry/inventory | Dua DOCX wajib belum memiliki bukti end-to-end lengkap yang ditemukan dalam pemeriksaan. Daily Guard Report bukan pengganti dua output inti. Template governance, role access, numbering, approval, historical binding, archive dan rendering regression perlu evidence | PARTIAL / MVP GAP |
| D6 Workflow, Approval, Leadership & RBAC Administration | Task inbox; review/reject/revise; signature/issue/archive; PETUNJUK/ARAHAN/REKOMENDASI/DISPOSISI; acknowledgement/action/response/closure; Super Admin RBAC console; atomic save; second approval; rollback; audit | User Management dan sejumlah RBAC/auth contracts tersedia; policy scope dibahas PR #345–#347 | Bukti lengkap Super Admin RBAC Console dan seluruh leadership direction lifecycle tidak ditemukan. Head Rudenim vs Super Admin separation, second approval, versioned policy, atomic save, rollback, cache invalidation dan audit acceptance perlu dibuktikan | PARTIAL / NOT EVIDENCED |
| D7 Intelligent Intake | OCR, authorized official message, transcript extraction, structured draft, confidence, validation queue, human verification, provenance, quarantine/raw vault | MFE evidence intake adapter dan evidence-to-daily-report capability tercatat | MFE adapter tidak membuktikan OCR/transcript/official message ingestion pipeline. Human verification, quarantine, provenance dan larangan direct intake→approved record perlu end-to-end evidence | PARTIAL |
| D8 Reporting & Operational Intelligence | Executive/RAP/PERKES/KAMTIB/TU/Head dashboards; KPI; briefing; turnaround; completeness; exceptions; trends; recommendations/follow-up | Statistics, room dashboard, daily report, MFE daily dataset/report capabilities tercatat | Role-specific dashboard isolation, KPI source-of-truth, data quality, reporting authorization dan controlled operational acceptance belum lengkap | IMPLEMENTED / RUNTIME GATED |
| D9 Pilot, Security Hardening & UAT | Controlled pilot; synthetic first; SOP/training; unit/integration/E2E; auth/RBAC regression; security/performance; backup/restore drill; audit integrity; DOCX regression; accessibility/usability; all named actors UAT | Banyak workflow CI dan synthetic tests. PR #348/#349 green; PR #352 runner compatibility green; PR #351 negative restore proof | PR #351 E2E/device failed at its recorded SHA; PR #353 E2E failed at its recorded SHA; restore success/scope isolation/export completeness not proven; actor UAT, performance/load, training, DOCX regression and D9 gate sign-off not evidenced | BLOCKED / NO-GO |
| D10 Production & Institutionalization | Authorized infrastructure/deployment; approved migration; monitoring/backup/IR; access review; RBAC recertification; training; KPI review; audit; improvement | Historical controlled synthetic runtime and CI evidence exists; governance locks explicitly retained | Production access not authorized; migration freeze active; no production migration/deployment approval; pilot and D9 acceptance incomplete | NO-GO |

## 4. P9.x technical workstream reconciliation

P9.x adalah platform/kernel workstream lintas fase D0–D10, bukan roadmap bisnis pengganti D0–D10.

| P9.x | Kontrak/tujuan dari Pengerjaan V.01 | Evidence/status yang dapat dipertahankan | Gap / next acceptance |
|---|---|---|---|
| P9.0 Repository Audit | Baseline dan repository reality | Repository audit lineage tersedia | Refresh source-grounded audit setiap baseline berubah |
| P9.1 Runtime Skeleton | Runtime foundation | Runtime skeleton/contract dan CI lineage ada | Verifikasi runtime composition pada target controlled non-production |
| P9.2 Configuration | Fail-closed config | Contract/tests dan AI-OFF boundary ada | Secret/env/runtime behavior dan deployment parity evidence |
| P9.3 Authentication Kernel | Identity/session | Auth/session implementation dan tests ada | Session lifecycle, revocation, role/profile consistency, runtime proof |
| P9.4 Authorization Kernel | Role+permission+scope+duty+resource+state+policy | Authorization kernel dan adversarial tests ada; PR #347–#349 memperbaiki beberapa jalur | Exact-scope membership harus konsisten untuk seluruh read/write/export/replay paths; PR belum merged |
| P9.5 Audit Kernel | Immutable audit, hash chain, actor/correlation, failure behavior | Hash-chain migration, immutable triggers, audit tests/CI lineage | Audit completeness, duplicate handling, failure policy dan resource-scoped audit access |
| P9.6 Database Adapter | Adapter, repository, RLS, schema contract, role separation | P9.6-A/B historical controlled-nonprod contract evidence; PR #344 adds runtime reality audit and scoped PostgREST read tests | Concrete runtime adapter composition and canonical DB access path still require acceptance; PR #344 open, one commit behind main at audit time |
| P9.7 Transaction + Idempotency | Atomic transactions and safe replay | Existing transaction/idempotency/NID concurrency contracts and tests | Runtime composition and unknown commit outcome semantics; mutation authorization before replay across every command |
| P9.8 Outbox | Reliable event publication | Outbox capability/test lineage in inventory | End-to-end integration with canonical mutation, retry, dead-letter/reconciliation and observability evidence |
| P9.9 Private Storage | Private file/object storage | Contract/capability lineage recorded | Runtime storage policy, signed access, malware/content validation, retention and authorization proof |
| P9.10 Observability | Structured logs, metrics, traces, correlation | Contract and controlled-nonprod evidence recorded in PROJECT_STATUS | End-to-end trace propagation and operational alert/runbook evidence |
| P9.11 Test Harness | Repeatable test and fixture system | Existing test harness and disposable PostgreSQL workflows | Unified coverage of exact-scope, restore/export, document and cross-domain acceptance |
| P9.12 CI | Deterministic CI gates | CI workflows exist; PR #344/#348/#349/#352 show green workflows on exact heads | Merge dependency and runner changes safely; require branch protection and exact-head evidence |
| P9.13 Kernel Certification | Integrated kernel gate | Workflow runs PASS on several PR heads, including #348/#349; #347 8/8 | Certification scope must not be overgeneralized; merged-main and runtime evidence remain separate |

## 5. Crosswalk: D phases × P9.x

| Business phase | Primary P9 dependencies | Required technical evidence |
|---|---|---|
| D0 | P9.0, P9.10 | baseline traceability, evidence registry, governance context |
| D1 | P9.4, P9.5, P9.7, P9.11 | permission catalog, process/document state machines, SoD, audit and contract tests |
| D2 | P9.2–P9.6, P9.9–P9.12 | trust boundary, identity, exact authorization, RLS, storage, audit, backup, CI |
| D3 | P9.3–P9.7, P9.9–P9.13 | identity, scoped CRUD, transactional mutation, audit, private documents, tests |
| D4 | P9.4–P9.8, P9.10–P9.13 | scope authorization, replay safety, atomic movement/leave, outbox, evidence |
| D5 | P9.4–P9.9, P9.11–P9.13 | template access, atomic issuance/numbering, immutable audit, private storage, DOCX regression |
| D6 | P9.2–P9.8, P9.10–P9.13 | RBAC policy versioning, second approval, audit, atomic save, rollback, cache invalidation |
| D7 | P9.2, P9.4, P9.5, P9.8–P9.13 | quarantine, provenance, human verification, access control, outbox and audit |
| D8 | P9.3–P9.6, P9.10–P9.13 | role/scope filtered queries, data freshness, provenance, KPI reconciliation, monitoring |
| D9 | P9.4–P9.13 | security, performance, restore, audit, UAT, evidence integrity |
| D10 | All relevant P9 gates | formal governance clearance, approved deployment/migration, operational controls |

## 6. PR/evidence register (snapshot 2026-12-29)

All PRs below were open and draft at audit time. None is treated as merged into main.

| PR | Head SHA | Scope | Latest observed CI at exact SHA | Audit disposition |
|---|---|---|---|---|
| #344 | bbfd78cf53ae8e888c3c8e64f1d56832d08ea9d6 | P9.6 adapter boundary, scoped read integration, runtime audit | 10/10 PASS | Review dependency/base drift; open/draft |
| #345 | c7b85c51a4db1cae0fc7b68ef7e8153decdf3f04 | Large documentation/source-audit bundle: P9.2–P9.6 contracts, policy decision, catalog SQL/test artifacts, and admin settings UI changes | 1 workflow PASS observed (MTA Feature Verification only) | Targets #344 branch; 132 changed files / 150 commits relative to #344 base. Not a policy-only PR; requires full scope and runtime-impact review |
| #346 | 243b2a9d8ca0d9120004f85d0e005c083b95e896 | Authorization bypass source audit | E2E FAIL; other observed workflows PASS | Documentation/source audit; open/draft |
| #347 | ce274482a7112e9f257daaf731728c34fd326a7b | Generic mutation exact-scope auth | 8/8 PASS | Not merged; review against #344/#345 |
| #348 | 956fd51a8b743e801fcbe456696a5f12d82a59db | Detainee notes scope auth + forward-only SQL | 10/10 PASS | Migration remains unmerged and governed |
| #349 | 3adaeed2ed898f2b43621c8ca726f3b01a9c374f | Movement replay authorization | 10/10 PASS | Review replay/destination semantics; not merged |
| #350 | f1fa5d145d03d58e1265d7c525800cafe0f71892 | Backup/restore source audit | 4 PASS, 2 in_progress at observation | Recheck exact-head workflows |
| #351 | ef67e52d53094dc3ee2e8be7beff9c302063e8ab | Disposable PostgreSQL restore negative-path proof | 7 PASS, E2E and Device Regression FAIL | Negative path only; no successful restore certification |
| #352 | 43a8554de2d9cc26257ae9a6aafd74625ebd6a19 | Playwright runner Ubuntu 24.04 compatibility | 5/5 PASS | Runner remediation; not a retroactive pass for other PR heads |
| #353 | 708982290d3465a1cb3509fad144a510e3a5c4ba | Safe scoped backup/restore architecture proposal | Static/NID/Domain/Production gate PASS; E2E FAIL | Design only; no runtime implementation |

### PR dependency and merge safety findings

- PR #344 base SHA is 0f8b79855955b40d4ef1e78b6cdf290c289fcf5f while main baseline is 27e194071b0980135504f363fad2f4a10834e6a1. Comparison at audit time showed #344 branch one commit behind main and 88 commits ahead/diverged. Rebase/merge-base review is required; do not merge blind.
- PR #345 targets PR #344 branch, not main. Its head is 150 commits ahead of that base and its diff contains 132 files, including catalog SQL/test artifacts and `web/admin-settings-v9.js`; therefore it is a broad stacked change, not a small policy-document PR. Only one workflow (MTA Feature Verification) was observed PASS for its exact head. Do not retarget it to main or merge it as a policy-only change. First split or explicitly review the full dependency bundle and verify no executable/database behavior conflicts with Migration Freeze.
- PR #347–#353 are independent branches from main at recorded heads, except as noted. Their shared workflow changes and overlapping auth/backup surfaces require cross-PR conflict review.
- CI PASS on a PR head does not change main and does not authorize merge/deployment.

## 7. Confirmed high-priority findings

### F-01 — Branch protection absent
The main branch API response at audit time reported protected=false and required status checks disabled. This conflicts with the project's evidence-based merge discipline. Repository administration permission may be required to enable protection/rulesets. Do not bypass this with informal merge approval.

### F-02 — Authorization bypass remains in main baseline
The baseline source contains an OWNER/ADMIN early-ALLOW in generic mutation authorization. PR #347 addresses this path; PR #348 and #349 address additional paths. Until accepted and merged under governance, treat the baseline as having an open security finding.

### F-03 — Backup export/restore is not safely scoped/certified
Source audit found global/unfiltered export roots and restore semantics that conflict with immutable audit history and omit activity/health roots. PR #350 documents findings; #351 proves one negative rollback path; #353 proposes safer design. Successful scoped restore/export completeness remains unproven.

### F-04 — P9.6 runtime adapter composition gap
The P9.6 runtime reality audit in PR #344 identifies that the adapter contract is not yet the deployed Edge API database path. The scoped PostgREST integration work is valuable but must not be described as proof that all application DB operations have been migrated to that adapter.

### F-05 — D5 mandatory DOCX outputs not evidenced end-to-end
The roadmap requires two mandatory DOCX outputs. Existing report/document capabilities do not by themselves satisfy the D5 contract. Record separate acceptance evidence for each document.

### F-06 — D6 RBAC/Leadership workflows not evidenced end-to-end
User management and security contracts exist, but the complete versioned Super Admin RBAC Console and leadership direction lifecycle have not been evidenced as accepted end-to-end workflows.

### F-07 — D7 intake scope must not be overstated
MFE evidence intake is not equivalent to complete OCR/official message/transcript ingestion with quarantine and human verification.

### F-08 — Feature inventory is stale relative to audit date
FEATURE_INVENTORY.md is dated 2026-09-27 and uses an older baseline. It should be refreshed only after checking exact current source and test evidence. Do not bulk-promote feature statuses.

## 8. Recommended execution sequence

### Wave A — Baseline and governance reconciliation
1. Reconcile PR #344 base drift and PR #345 dependency.
2. Cross-review #347–#349 against the canonical authorization matrix and each other.
3. Require exact-head CI and review evidence for every candidate.
4. Establish branch protection/rulesets with required checks if repository permissions allow.
5. Update the project status ledger after the PR disposition is known.

### Wave B — P9.6 closure evidence
1. Prove exact-scope authorization on all read/write/export/restore/replay routes.
2. Map scope derivation for every backup root from actual schema/FK definitions.
3. Implement and test scoped export with snapshot consistency, pagination, per-root counts/fingerprints, and completion marker.
4. Design and test safe scoped restore preserving destination audit history and including required activity/health roots.
5. Demonstrate successful and negative restore in disposable PostgreSQL, including two-scope isolation and atomic rollback.
6. Reconcile runtime adapter composition without introducing a competing database path.

### Wave C — P9.7–P9.13 integrated kernel
1. Validate transaction and idempotency lifecycle including IN_DOUBT/unknown commit.
2. Integrate outbox and audit atomically with critical domain mutations.
3. Validate private storage authorization and provenance.
4. Ensure trace/correlation, metrics, health and actionable alerts.
5. Run consolidated tests and exact-head CI.
6. Re-certify kernel only for the proven runtime boundary.

### Wave D — Business MVP closure
1. Complete D5 DOCX Surat Izin Keluar Sementara.
2. Complete D5 DOCX Surat Tugas Pengawalan.
3. Implement document template registry, version binding, numbering/register, approval/signature metadata, hash, download audit, archive.
4. Complete D6 workflow, leadership direction and Super Admin RBAC console according to D1/D2 policy.
5. Complete D7 controlled intake pipeline with mandatory human verification.
6. Reconcile D8 dashboards/KPIs to canonical source and role/scope permissions.

### Wave E — D9/D10
Only after prior gates:
- actor-based UAT;
- SOP/training;
- load/performance and accessibility;
- backup/restore drill;
- security/RBAC regression;
- governance clearance;
- production deployment and institutionalization.

## 9. Gate acceptance checklist

A phase may be marked complete only when all applicable items have evidence:

- [ ] Blueprint requirement mapped to one or more deliverables.
- [ ] Process/data/authority contract approved where applicable.
- [ ] Feature IDs and inventory updated without duplicate identity.
- [ ] Source implementation exists on a traceable commit.
- [ ] Positive and negative tests exist.
- [ ] Exact-head CI passed for relevant workflows.
- [ ] Security/scope/SoD tests passed.
- [ ] Controlled runtime evidence exists where required.
- [ ] UAT actor evidence exists for business acceptance.
- [ ] Audit/provenance evidence exists.
- [ ] Backup/restore evidence exists where data recovery is relevant.
- [ ] Deployment and production authorization are explicitly approved before production claims.

## 10. Explicit non-claims

This reconciliation does NOT claim:
- all D0–D10 phases are complete;
- all P9.x contracts are runtime-complete;
- all PRs listed are merged;
- production database or real detainee data has been tested;
- successful complete scoped backup/restore is certified;
- D5 mandatory DOCX outputs are accepted;
- D6 RBAC/leadership workflows are complete;
- D7 intelligent intake is complete;
- production readiness or D10 approval.

## 11. Next review trigger

Re-run this matrix when any of the following occurs:
- PR #344–#353 changes state or head SHA;
- a security finding is fixed/merged;
- D5 DOCX acceptance evidence is added;
- D6 RBAC/leadership acceptance is added;
- P9.6 backup/restore positive-path and two-scope proof is complete;
- governance explicitly changes migration/production/AI constraints.

Until then, this document remains an audit baseline and does not change the authoritative roadmap.


## 12. P0 dependency deep-review addendum (2026-12-29)

A follow-up inspection of current PR metadata, changed-file inventories, compare results and exact-head workflow runs refined the earlier dependency assessment:

### PR #344
- Still open/Draft, base main, head `bbfd78cf53ae8e888c3c8e64f1d56832d08ea9d6`, mergeable=true in the latest snapshot.
- Compared with current main `27e194071b0980135504f363fad2f4a10834e6a1`: compare API reports diverged, 88 commits ahead and 1 behind, merge base `0f8b79855955b40d4ef1e78b6cdf290c289fcf5f`, with 27 changed paths in the diff.
- Exact-head workflow lookup returned 10/10 successful workflows: NID Concurrency, P9.6 Local PostgreSQL Reconciliation, P1 Runtime Observation, P9.13 Kernel Certification, Feature Verification, Static Integration, Production Readiness, E2E Journey, Device Regression, Domain CI.
- These results do not remove the source/runtime adapter findings recorded in PR #344 itself. Review diff and history before merge; do not equate CI success with full runtime adapter composition certification.

### PR #345
- Still open/Draft; base is branch `fix/p96-adapter-boundary-hardening-2026-12-29` at `bbfd78cf53ae8e888c3c8e64f1d56832d08ea9d6`; head `c7b85c51a4db1cae0fc7b68ef7e8153decdf3f04`.
- Compare from #344 head to #345 head reports 150 commits ahead, 0 behind and 132 changed files.
- Changed files include extensive P9.2/P9.3/P9.4/P9.5/P9.6 documentation, P9.6 catalog SQL, catalog static safety tests, settings navigation regression, and `web/admin-settings-v9.js`.
- PR body describes documentation/source review, but changed-file inventory proves this is not a policy-only documentation packet: it includes SQL/test artifacts and a web admin settings source file. Inspect exact patches and classify every changed artifact before merge; verify no SQL execution/migration or runtime change is inadvertently treated as documentation-only.
- Exact-head workflow lookup returned only one completed PASS: MTA Feature Verification. No broad 10/10 claim is supported.
- Recommendation: keep #345 Draft/open; do not retarget to main or merge as a narrow policy PR. Split changes by coherent, independently reviewable scope if feasible, or perform a full 132-file review with explicit migration-freeze compatibility checks.

### PR #347/#348 overlap
- Both PRs modify `supabase/functions/mta-api/index.ts` and the same E2E/Device workflow files.
- #347 changes generic mutation scope authorization; #348 changes detainee activity/health note scope authorization and adds a forward-only migration plus PostgreSQL/security tests.
- These changes touch adjacent authorization boundaries but do not overlap the same exact hunk in the inspected patches. A combined review is still required because both establish the same exact-scope policy and both modify the same Edge API file.
- #349 adds a separate movement transaction migration and tests; it enforces actor/profile/detainee exact-scope membership before idempotency replay. Its destination room validation remains after replay, so the intended replay contract must explicitly decide whether a previously committed replay remains valid if destination room state changes after the original operation.
- No PR is merged by this addendum. Migration Freeze remains in force.

### Updated next action
1. Do not merge or retarget #345.
2. Perform full patch-level review of #344 and identify any conflict with current main and #345's stacked base.
3. Review #347/#348 together at the Edge API authorization boundary; preserve one canonical policy and avoid duplicate/contradictory checks.
4. Review #349 replay semantics and disposable PostgreSQL coverage.
5. Only after review, decide whether to split #345 or leave it as a separately gated documentation/source-audit bundle.


### PR #345 description-versus-diff consistency finding

Patch-level spot checks confirm a material mismatch between PR #345's safety description and its actual changed-file inventory:
- `web/admin-settings-v9.js` changes executable browser code: the settings function becomes async and production role gating calls the authenticated server-side `/me` identity endpoint instead of trusting local `adminSettings.role`.
- `test/p9.6-catalog-static-safety.test.mjs` adds an executable Node test suite.
- `p9.6/catalog/q01-target-session.sql` and Q02–Q13 are SQL catalog queries designed as SELECT-only inspection queries; they are not migrations, but they are executable SQL artifacts.
- The PR body states no application code, executable test, SQL migration, or runtime behavior changed. That statement is inaccurate for application code and executable tests, while the SQL files appear to be read-only catalog inspection rather than schema migrations.
- The inspected static SQL test explicitly documents an E-string escaped-quote limitation and states parser validation remains required; this guard must not be represented as a PostgreSQL parser or a complete SQL safety proof.
- The admin settings change is a client-side gate improvement, not a replacement for server-side authorization. Server enforcement and scope membership must remain authoritative.

Disposition: keep PR #345 Draft/open; update its description to accurately disclose executable source/test changes, and complete review of the 132-file diff before any merge. No PR metadata was changed in this continuation.


## 13. P0 generic detainee scope-rebinding defect and remediation (2026-12-29)

A patch-level review of PR #347 identified a scope integrity defect in `authorizeGenericMutation`:
- For resource `detainees`, the previous PR #347 patch derived `requestedScopeId` from `body.scope_id` before falling back to the persisted `current.scope_id`.
- For PATCH, this could authorize a request based on membership in the new scope without proving membership in the detainee's existing scope, creating a potential cross-scope rebind path through the generic mutation route.
- The generic mutation route must not perform scope transfer. A cross-scope transfer, if a business requirement exists, must be a separate domain workflow with explicit source and destination authorization, atomic state transition, audit and regression coverage.

### Remediation committed to PR #347 branch
- Branch: `fix/p96-owner-admin-scope-membership-2026-12-29`
- Commit 1: `130af5b849ef99e50ba1418cff8ed640fb2ee323` — deny PATCH when requested scope differs from the persisted detainee scope.
- Commit 2: `03ca7398008155f254044f9add0f72092991fab2` — add regression assertions for the rebind denial.
- Verified both guard and regression assertions are present on the branch.
- Exact-head workflow lookup for `03ca7398008155f254044f9add0f72092991fab2` returned no runs at verification time. CI is pending/not yet evidenced; no PASS claim.
- PR #347 remains Draft/open/unmerged. No migration or production operation was executed.

### Remaining acceptance
- Execute behavioral tests for POST, same-scope PATCH, cross-scope PATCH denial, missing scope, and membership revocation.
- Verify the generic mutation RPC cannot alter `scope_id` through alternate payload aliases or indirect fields.
- Reconcile source-level assertions with an isolated PostgreSQL test of persisted scope invariants.
- Keep production readiness NO-GO until all required gates are evidenced.


## 14. P0 authorization follow-up — NULL scope rebind and internal movement RPC ACL (2026-12-29)

### PR #347 — generic detainee scope immutability
- Current head: `8f3f8aa9e95fbedca3ef6746f9e65bcea532007d`; base remains main at `27e194071b0980135504f363fad2f4a10834e6a1`; PR remains Draft/open/unmerged.
- A second review tightened the guard from checking only non-null persisted scopes to rejecting every non-POST request where `requestedScopeId !== currentScopeId`. This also denies the previously uncovered `NULL → scope` rebind case.
- Commits: `84231fdcaf73d516f9d3f43c3b6cc21b8d9a330c` (guard) and `8f3f8aa9e95fbedca3ef6746f9e65bcea532007d` (regression assertion).
- Exact-head workflow snapshot: Feature Verification, Static Integration Gate, P1 Runtime Observation, P9.13 Kernel Certification and NID Concurrency Certification completed PASS. Device Regression, Domain CI and End-to-End Journey Certification were still in progress at the latest refresh. Do not claim 8/8 completion for this head yet.

### PR #349 — SECURITY DEFINER internal function ACL
- Current head: `def3f97cbe4016930321e35bc18ff6e389d1824a`; PR remains Draft/open/unmerged; migration remains authored only and has not been applied.
- Review found that the replacement migration recreated `mta_internal.execute_movement_transaction` as SECURITY DEFINER without explicitly revoking EXECUTE from `PUBLIC`, `anon`, and `authenticated`. The original migration also did not establish an explicit deny-by-default ACL for this internal function.
- The hardening migration now revokes EXECUTE from `PUBLIC`, `anon`, and `authenticated`, then grants it only to `service_role`. The public wrapper is likewise explicitly revoked from those roles and granted to `service_role`.
- Commit `eaec886448cc1d8c9acc5612a3e317f4cf7ed7a7` adds the ACL statements; commit `def3f97cbe4016930321e35bc18ff6e389d1824a` adds source regression assertions.
- The prior head had 10/10 workflow PASS. That evidence does not certify the ACL follow-up head. At latest exact-head lookup, no workflow runs had yet appeared for `def3f97c...`; status is pending, not PASS.

### PR #348 — detainee notes
- Exact-head workflow lookup for `956fd51a8b743e801fcbe456696a5f12d82a59db` returned 10/10 completed PASS, including P9.6 Local PostgreSQL Reconciliation.
- The PR body still correctly states the migration has not been applied to any database. Workflow PASS is CI evidence, not approval to apply the migration.

### Gate and disposition
- Keep #347, #348, #349 and #354 Draft/open pending combined review, exact-head CI, and required isolated PostgreSQL behavioral evidence.
- Verify direct EXECUTE denial for anon/authenticated and success for service_role in disposable PostgreSQL; static ACL assertions alone are insufficient.
- Continue to preserve main baseline `27e194071b0980135504f363fad2f4a10834e6a1`, Migration Freeze=TRUE, production writes OFF, AI OFF, and no production deployment.


### PR #349 exact-head CI correction (2026-12-29)
- The first CI attempt after the ACL change failed in Domain CI's JavaScript regression suite because the new source-regex assertion was over-escaped. This was a test assertion defect; the failure log did not indicate a SQL migration execution failure.
- Corrected the assertion in commit `3e1e7427a2779b15f706d4ca590bc9fb223d23c0`.
- Exact-head lookup for the corrected commit now shows all 10 expected workflows queued. No PASS claim is made until these runs complete.
- PR #347 latest exact-head snapshot: 7/8 workflows PASS; Device Regression remains in progress.


### PR #349 — actual PostgreSQL ACL integration test added (2026-12-29)
- Commit `47a5f3da9e4197972776255484e5a02f9e527745` adds `test/p11-movement-rpc-acl-postgres-integration.sql`, which checks effective EXECUTE privileges for `anon`, `authenticated`, and `service_role` on both internal and public movement RPC signatures using PostgreSQL `has_function_privilege`.
- Commit `3e49d22ce2cedc2bc0abf7ab0c7c650d070f9bbe` wires this check into `p9.6-local-reconciliation.yml` after disposable PostgreSQL migration replay.
- This upgrades the ACL evidence from source-regex-only to an executable disposable-PostgreSQL privilege assertion. It has not yet been executed on the latest head; exact-head CI is pending.
- No production database was accessed, no production migration was applied, and no deployment was performed.


### PR #349 exact-head evidence refresh (2026-12-29)
- Head `3e49d22ce2cedc2bc0abf7ab0c7c650d070f9bbe` P9.6 Local PostgreSQL Reconciliation completed PASS. Its job log explicitly contains `P11_MOVEMENT_RPC_ACL_INTEGRATION_PASS`, proving effective EXECUTE privilege checks ran in disposable PostgreSQL.
- Device Regression, Feature Verification, Static Integration Gate, P1 Runtime Observation, P9.13 Kernel Certification, and NID Concurrency Certification completed PASS at latest refresh.
- Domain CI and End-to-End Journey were still in progress; Production Readiness Gate was still running. Do not call the whole PR certified until all exact-head workflows complete.
- Clarification: migration was replayed only in ephemeral CI PostgreSQL; it has not been applied to production or a persistent environment.


### Final refresh for PR #349 head `3e49d22ce2cedc2bc0abf7ab0c7c650d070f9bbe` (2026-12-29)
- Completed PASS: P9.6 Local PostgreSQL Reconciliation (including actual ACL privilege test), P1 Runtime Observation, Device Regression, P9.13 Kernel Certification, NID Concurrency Certification, Feature Verification, Static Integration Gate, and Production Readiness Gate (8/10).
- Domain CI remains in progress at `Controlled execution evidence harness`.
- End-to-End Journey browser matrix has completed on desktop, phone, tablet, and desktop-HD; final `certify` job remains queued.
- Overall PR #349 exact-head CI is not yet complete. Maintain Draft/HOLD until Domain CI and E2E certify.


### P11 movement replay behavioral test added (2026-12-29)
- PR #349 head advanced to `b71b1df8ef606f6b8a1a891e348c5be65f8d516b` after adding behavioral PostgreSQL checks in `test/p11-movement-rpc-acl-postgres-integration.sql`.
- Synthetic disposable-DB scenarios: initial movement, authorized replay returns same movement identity, no duplicate movement/placement/outbox, replay after active membership revocation is denied, request hash conflict is denied, and OWNER without active membership is denied.
- The test is wrapped in a transaction and rolled back. It is wired into the existing P9.6 workflow because the workflow already runs this exact test file after migration replay.
- New exact-head CI was queued at refresh; no behavioral PASS claim yet. Previous head `3e49d22ce2cedc2bc0abf7ab0c7c650d070f9bbe` had 10/10 PASS before the new test was added.
- PR #347 exact-head workflow refresh is now 8/8 PASS, including Device Regression. This does not substitute for behavioral DB coverage of its generic mutation scope rules.


### P11 behavioral PostgreSQL result — exact head `b71b1df8ef606f6b8a1a891e348c5be65f8d516b`
- P9.6 Local PostgreSQL Reconciliation completed PASS.
- Job log contains both `P11_MOVEMENT_RPC_ACL_INTEGRATION_PASS` and `P11_MOVEMENT_REPLAY_BEHAVIOR_INTEGRATION_PASS`.
- Verified scenarios in disposable PostgreSQL: first execution, authorized replay returns same movement ID, movement/placement/outbox/idempotency side effects remain unique, membership-revoked replay is denied, changed request hash is denied, and OWNER without active membership is denied.
- Full exact-head ten-workflow suite is not yet complete: at refresh P1 Runtime Observation, Static Integration Gate, Feature Verification, P9.6, and NID Concurrency were completed PASS; Domain CI, Device Regression, E2E, P9.13, and Production Readiness were still running or queued.
- PR #347 exact-head `8f3f8aa9e95fbedca3ef6746f9e65bcea532007d` has 8/8 workflows PASS, including Device Regression.


### P9.6 generic mutation behavioral authorization coverage added (2026-12-29)
- PR #347 advanced to `4c167a141ffb6a96d2bc792d43012ce6c250a32a`.
- Added behavioral tests that execute the actual `authorizeGenericMutation` function extracted from the Edge Function with a deterministic query-builder double.
- Cases: exact active membership POST allow; OWNER/ADMIN/EDITOR without membership deny; same-scope PATCH allow; cross-scope and NULL-to-scope detainee rebind deny; revoked membership deny; related-resource detainee rebind deny; missing target detainee deny.
- Exact-head workflows queued at refresh; no PASS claim until CI completes.
- PR #349 exact head `b71b1df8ef606f6b8a1a891e348c5be65f8d516b` now has 10/10 workflows PASS, including the P9.6 disposable PostgreSQL movement replay behavioral test.


### Generic related-resource NULL rebind finding and remediation
- Further review of PR #347 found that the related-resource PATCH guard only denied rebind when the persisted `detainee_id` was truthy. Legacy rows with NULL could therefore be assigned a detainee through a generic PATCH.
- Commit `9c6c9e9d5a93741c474d55a2d8d3d256bc661eaa` updates the guard to reject all non-POST changes where persisted and requested detainee IDs differ, including NULL → detainee.
- Commit `3c37965db5a7f6db6eb544aa95c1dff803c481b0` adds a behavioral test for the NULL → detainee denial.
- Exact-head CI is pending. A prior Domain CI failure on head `4c167a141ffb6a96d2bc792d43012ce6c250a32a` was a test expectation mismatch for an unsupported generic `placements POST`; corrected on subsequent commit to expect `RESOURCE_ACTION_DENIED`. The failed head is not certified.


### Correction to related-resource PATCH finding
- The earlier note about NULL → detainee on generic related-resource PATCH is qualified: current `MUTATION_ROLE_POLICY` denies `placements PATCH` before the scope helper runs (`RESOURCE_ACTION_DENIED`). No reachable generic placements PATCH path was demonstrated.
- The defensive guard remains in source for future policy changes. Behavioral tests now assert the actual current deny-by-policy behavior. The detainee PATCH rebind tests remain separate and continue to exercise the reachable detainee mutation path.
- Corrected test commits: `c77a03edf714c59b065ef1c1674139155ed7b143`, `d4320887bbe5c3cd57fd0770bf62388208d2e3aa`. Exact-head CI pending.


### Block / Room scope boundary regression coverage
- PR #347 commit `967a2bd26c65bca073c9656124d94d5cbe0b7702` adds regression checks that Block/Room POST requires active profile-scope membership and forces server-resolved `scope_id` rather than trusting client input.
- Room POST additionally verifies Block existence, ACTIVE status, and exact scope equality.
- Generic Block/Room PATCH and DELETE remain denied pending dedicated master-data commands.
- Exact-head CI is running; certification remains pending.


### Backup / restore forensic finding — audit immutability conflict (P0)
- The restore SQL \`supabase/operations/mta_backup_restore_transaction_v1.sql\` executes \`DELETE FROM public.mta_audit_events\` before re-inserting the backup audit rows.
- The canonical audit migration \`supabase/migrations/20260923041000_mta_audit_hash_chain_v1.sql\` installs \`mta_audit_immutable_delete\` and \`mta_audit_immutable_update\` triggers. The immutable trigger raises \`AUDIT_IMMUTABLE_HISTORY\` for every UPDATE/DELETE.
- Therefore, on a database where the canonical audit immutability trigger is active, the restore transaction's audit DELETE is rejected. The transaction rolls back; restore cannot complete as currently authored. This is a source-level incompatibility, not a production execution result.
- Do not disable or bypass the immutable trigger to make restore work. Restore design must preserve historical audit evidence and define a separate, verifiable recovery epoch / append-only reconciliation strategy.
- The restore RPC also checks for a prior successful restore in \`mta_audit_events\` before validating the actor's active profile and exact scope membership; authorization must precede replay disclosure.
- API backup export currently reads eight root tables using unfiltered \`.select("*")\` and no pagination or consistent snapshot. Its role-only OWNER/ADMIN gate does not establish exact active scope membership. The scope count is capped at 1,000 and is not proof that the full dataset was captured.
- Health and activity records are not among the eight backup roots. Backup/restore completeness is therefore not certified for the full operational domain.
- The Edge Function appends a second \`BACKUP_RESTORE\` event after the RPC has already appended one inside the restore transaction, creating duplicate restore audit events on successful execution.
- Status: P0 HOLD. Migration freeze remains active. No restore, production DDL/DML, or production deployment was executed.


## 15. P9.6 — Ambiguous multi-scope master-data creation (2026-12-29)

**Finding:** the generic API creation path for `detainees`, `blocks`, and `rooms` previously selected an arbitrary active profile scope using `limit(1).maybeSingle()`. A user with more than one active membership could therefore create a record in a scope they did not explicitly select. This is a scope-selection correctness defect, even when each membership itself is valid.

**Remediation in PR #347:** resolve at most two active memberships. If exactly one exists, retain the single-scope convenience path. If more than one exists, require an explicit `scope_id` and verify that it is among the actor's active memberships. Missing membership remains denied; an unassigned requested scope is denied. Server-side scope assignment remains authoritative and client scope is never trusted without membership verification.

**Evidence:** behavioral tests cover single-membership inference, explicit selection among multiple memberships, missing selection, unassigned scope, and no active membership. These tests and all downstream workflows must pass on the exact PR head before review approval.

**Gate:** no migration or production deployment is authorized by this source-level remediation. Migration Freeze remains TRUE; production writes remain OFF.


## 16. P9.6 — Frontend scope-selection contract is not yet wired (2026-12-29)

**Finding:** PR #347 correctly requires an explicit, verified `scope_id` when an actor has multiple active scope memberships. A source review of the current frontend contract at baseline `27e194071b0980135504f363fad2f4a10834e6a1` found that the selection path is not yet wired end-to-end:

- `web/admin-settings-v9.js`: `p9saveBlock()` calls `createBlock(d,{code,name,status})` without `scopeId`; the Add Room form calls `createRoom(d,{blockId,code,name,capacity,type,gender,status,note})` without an explicit scope selection.
- `web/mta-domain-commands-v2.js`: production Block POST body omits `scope_id`; Room POST body omits `scope_id` even though its selected Block is already available to the command. The Room command should derive the canonical target scope from the selected Block, not from an independent client-provided value.
- `web/mta-production-state-adapter-v1.js`: `mutateDetainee()` destructures and sends the detainee fields without `scope_id`, so the current Detainee create path also cannot express a selected scope.
- `supabase/functions/mta-api/index.ts`: GET `/me` currently returns user, profile, and role only; it does not return the actor's active scope choices for a selector.

**Impact:** the server-side behavior remains fail-closed, but multi-scope users cannot complete create flows through the current UI because the UI has no supported way to select and submit the required scope. Single-active-scope users retain the server-side inference path. This is a usability/integration blocker, not evidence of an authorization bypass.

**Required follow-up before multi-scope UAT:** expose only the authenticated actor's active memberships from `/me` (with safe scope display metadata); add an explicit scope selector to Detainee and Block creation; derive Room scope from the selected active Block and have the server verify exact scope equality; propagate the selected scope through command adapters; add behavioral tests for the UI-to-API payload and denial of missing/unassigned selections. Do not add a client-side scope cache as an authority source.

**Gate:** PR #347 must not be described as end-to-end multi-scope UX complete until this integration slice is implemented and verified. No production write, deployment, migration, or change to `main` is authorized by this finding. Migration Freeze remains TRUE; production writes remain OFF; AI remains OFF.


### 16.1 Multi-scope UI remediation implementation started (2026-12-29)
- PR #357 was opened as an integrated stacked change based on PR #347 and retargeted to `main` for full repository CI. It adds authenticated `/me.activeScopes`, runtime hydration, a multi-scope selector for Detainee and Block creation, Room scope derivation from its selected Block, and a UI-to-API regression contract test.
- PR #357 remains Draft/HOLD. First integrated run exposed one stale assertion in `test/settings-navigation-regression.test.mjs`; the test was updated to expect the new explicit `scopeId` argument. A separate runner issue was identified in Cross-Device Hardening: `ubuntu-latest` resolved to Ubuntu 26.04, unsupported by Playwright 1.55. The workflow was pinned to Ubuntu 24.04.
- Earlier exact-head evidence on the pre-fix stack: P9.6 Local PostgreSQL Reconciliation PASS, NID Concurrency PASS, Static Integration Gate PASS, Feature Verification PASS, P1 Runtime Observation PASS, Identity Resolution UI PASS. Domain CI was 290/291 because of the stale assertion; Cross-Device Hardening failed before browser execution because of the unsupported runner. These are superseded by the new exact-head run and must be re-evaluated.
- Current integrated head at this note: `c0d3464df26126d1f95ee469032b823772da73b3`. Full exact-head CI is queued/in progress. No overall pass claim yet.
- Governance unchanged: no merge, deployment, production DDL/DML, or production write. Migration Freeze TRUE; production writes OFF; AI OFF.


### 16.2 Integrated multi-scope stack — exact-head CI complete (2026-12-29)
- PR #357 exact head `c0d3464df26126d1f95ee469032b823772da73b3` completed all 12/12 configured workflow runs with conclusion SUCCESS: Domain CI, Static Integration Gate, Feature Verification, Identity Resolution UI, P9.6 Local PostgreSQL Reconciliation, NID Concurrency Certification, P9.13 Kernel Certification, P1 Runtime Observation, Device Regression, Cross-Device Hardening, End-to-End Journey Certification, and Production Readiness Gate.
- Domain CI evidence: 291/291 JavaScript regression tests PASS; 667/667 TypeScript domain tests PASS; the new six multi-scope UI/API contract tests are included and PASS. The previous 290/291 failure was the stale Block create assertion and is corrected on this exact head.
- Cross-Device Hardening completed 6/6 device profiles after pinning its runner to Ubuntu 24.04; the prior failure was browser installation on unsupported Ubuntu 26.04, before browser execution.
- E2E completed application journey plus phone, tablet, desktop, and desktop-HD browser journeys, followed by certification PASS.
- Important limitation: the Production Readiness Gate workflow's SUCCESS is controlled synthetic CI evidence only. It does not authorize production deployment or prove production readiness. The backup/restore API remains fail-closed under the separate P0 control until the immutable-audit recovery design is implemented and independently certified.
- PR #357 remains Draft/HOLD for human combined review. Main branch still equals baseline `27e194071b0980135504f363fad2f4a10834e6a1`; no merge or production action occurred.
- Governance unchanged: Migration Freeze TRUE; production writes OFF; AI OFF; synthetic-only verification boundary maintained.


## 17. Reconciliation of Pengerjaan V.01 — P9.2 through P9.5 (2026-12-29)

This section maps the uploaded Pengerjaan V.01 architecture contract to the actual MTA DETENI implementation. The document is treated as a target contract, not as evidence that a control is implemented or certified. Existing canonical Supabase Edge Function architecture is preserved; generic Node variables such as `DATABASE_URL`, `AUTH_SECRET`, and `SESSION_SECRET` are not introduced without an architecture decision because authentication and database access are currently Supabase-native.

| Contract area | Existing implementation/evidence | Current disposition | Remaining gate |
|---|---|---|---|
| P9.2 configuration | `docs/03-implementation/P9.2-RUNTIME-CONFIG-CONTRACT-v1.0.md`, shared `supabase/functions/_shared/runtime-config.mjs`, and `test/mta-runtime-config.test.mjs`; fail-fast URL/key/environment validation and dual production-write gate | IMPLEMENTED / SOURCE TESTED | Preserve secrets outside Git/client/logs; runtime environment and deployment evidence remain separate. AI remains OFF and must not become a startup dependency. |
| P9.3 authentication/session | Forensic audit PR #337 and readiness PR #339; current `mta-login` preserves generic `INVALID_LOGIN`; `mta-api` enforces Edge forced-change gate | NOT CERTIFIED; P93-A01..A05 OPEN | Database-boundary forced-change policy, target-session revocation semantics, truthful revocation response, shared login throttling/audit, credential saga and direct PostgREST/old-token tests. Migration freeze and isolated Auth environment block implementation/certification. |
| P9.4 authorization | `docs/03-implementation/P9.6-AUTHORIZATION-MATRIX.md`, executable matrix tests, P9.6 source guards and PRs #347–#349; integrated multi-scope UI/API PR #357 exact head previously passed 12/12 configured CI workflows | IMPLEMENTATION IN PROGRESS; REVIEW HOLD | Combined source/migration/RPC review across #347, #348, #349 and #357; do not infer global privilege from OWNER/ADMIN. Preserve exact active scope membership and resource-scope invariants. |
| P9.5 audit | Hash-chain writer/verifier migration `20260923041000...`, monotonic sequence/epoch migration `20261002040000...`, epoch metadata RLS migration `20261013093000...`, synthetic tamper test and static SQL contract | IMPLEMENTED / PARTIALLY VERIFIED | Database-backed writer/verifier, append ordering, immutable UPDATE/DELETE, tamper detection and recovery test added in PR #358; exact-head PostgreSQL run is pending. |

### 17.1 Important architectural interpretation
- The uploaded generic environment examples are not copied literally. MTA DETENI uses Supabase Edge Functions; `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY` are the actual provider-native runtime contract.
- `APP_ENV` is represented by the canonical `MTA_ENVIRONMENT`; the production write gate requires both `MTA_PRODUCTION_WRITES_ENABLED=true` and `MTA_ENVIRONMENT=PRODUCTION`.
- Storage, WhatsApp, and AI credentials are not added to the shared loader merely because they appear in the generic blueprint. Each integration remains an optional adapter with separate secret scope and authorization. AI is OFF; missing AI credentials must not prevent core application startup.
- Authentication and authorization remain separate decisions. The current P9.3 findings must be closed before treating session state as certified; role alone is not operational authority.
- The audit sequence migration is the canonical ordering boundary for the active chain. Verification must use `audit_sequence`, not client-supplied `occurred_at`, and the PostgreSQL integration evidence in PR #358 is required before P9.5 can be marked fully verified.

### 17.2 Evidence and governance
- P9.2 source tests are present; no production secrets/configuration were read or changed in this reconciliation.
- P9.3 remains NOT CERTIFIED. No migration was created/applied to close P93-A01, and no Supabase Auth session semantics were assumed.
- P9.4 remains under feature-branch review. PR #357's previous 12/12 CI evidence applies only to its exact head `c0d3464df26126d1f95ee469032b823772da73b3`; later documentation or other PR heads do not inherit that result.
- P9.5 database integration is isolated to disposable PostgreSQL and is pending the exact-head CI result of PR #358.
- Main remains at `27e194071b0980135504f363fad2f4a10834e6a1`. No merge, deployment, production DDL/DML, or production write occurred. Migration Freeze TRUE; production writes OFF; AI OFF.


### 17.3 P9.5 PostgreSQL integration exposed a verifier defect (2026-12-29)
- First database-backed execution in PR #358 (head `3612cc904a608d9085a9f35bd2786900d7e2a396`) failed at the valid-chain check with `AUDIT_SEQUENCE_GAP_OR_REORDER` for sequence 8. All migrations replayed, the detainee-notes PostgreSQL/RLS integration passed, and controlled non-production scope provisioning passed before the P9.5 gate.
- Root cause: PostgreSQL `nextval()` allocation is non-transactional. Values consumed by rolled-back test transactions or unused reservations are not reused. The existing verifier incorrectly required active epoch values to equal a contiguous counter beginning at 1, treating legitimate gaps as tampering.
- Security distinction: a sequence gap is not itself an integrity failure. The authoritative checks are positive sequence values in strictly increasing order, required sequence presence for every active-epoch event, and uninterrupted `previous_hash` plus canonical event-hash verification.
- PR #358 now carries a draft forward-only verifier correction migration `20261229123000_mta_audit_sequence_gap_tolerance_v1.sql`, plus integration cases that deliberately burn sequence values before/between committed events, prove valid hash-link verification, require missing active sequence detection, assert immutable UPDATE/DELETE, detect tampering, restore the synthetic row, and re-verify the chain.
- This migration has not been applied to any shared or production database. It is replayed only by disposable PostgreSQL CI on the feature branch. Exact-head validation for PR #358 is pending.
- P9.5 remains NOT CERTIFIED until the corrected exact-head PostgreSQL integration and all required CI pass, followed by independent review. Migration Freeze TRUE; production writes OFF; AI OFF.


### 17.4 P9.5 gap-tolerant verifier — disposable PostgreSQL PASS (2026-12-29)
- Corrected exact PR #358 head: `169e53bf39da6db19adef91433dc0cd0ded7112c`.
- `MTA P9.6 Local PostgreSQL Reconciliation` completed SUCCESS. The job replayed every repository migration into its disposable PostgreSQL service, passed the detainee-notes transaction/RLS gate and controlled non-production scope provisioning, then passed the new P9.5 integration SQL. Read-only introspection and reconciliation artifact validation also passed.
- The new SQL test deliberately consumes sequence values before and between committed audit events, inserts a second event with an earlier `occurred_at`, verifies the sequence/hash-link chain, checks immutable UPDATE/DELETE rejection, simulates tampering and verifies detection, checks that a missing active-epoch sequence is rejected, restores the synthetic row, and verifies the chain again.
- Static Integration Gate, Feature Verification, and P1 Runtime Observation also completed SUCCESS on this exact head. NID Concurrency and P9.13 Kernel Certification were still running at the time of this note; Domain CI, Device Regression, E2E Journey, and Production Readiness workflow results were pending. Do not claim full exact-head CI PASS until every configured workflow completes.
- This is controlled disposable-database evidence only. The draft migration `20261229123000_mta_audit_sequence_gap_tolerance_v1.sql` has not been applied to a shared or production database. PR #358 remains Draft/HOLD for independent review and full exact-head CI. Migration Freeze TRUE; production writes OFF; AI OFF.


### 17.5 P9.4 secondary multi-scope ambiguity found and corrected in source (2026-12-29)
- During combined review of PR #347/#357, a separate path remained ambiguous: `GET/PATCH admin-config` selected the first active membership using `.limit(1).maybeSingle()`. For a user with multiple active scopes this could read or update an arbitrary scope, even though the detainee/block/room create forms already required explicit selection.
- Expanded PR #357 head `54a92049701fd5306086e182faf3745781fefa62` removes this first-row selection. GET requires `?scope_id=`; PATCH requires `body.scope_id`; both are verified through `resolveActiveWriteScope` against the authenticated profile's exact active membership.
- The production adapter now loads/saves admin configuration with an explicit selected scope, auto-selects only when exactly one active scope exists, clears a stale selection after membership revocation, and keeps admin configuration optional for operational hydration when no selection is available. Admin settings UI exposes the active-scope selector.
- Added regression contract assertions for the API route, adapter propagation, and selector. This is source-level remediation only; current expanded PR #357 exact-head CI is running and has not yet certified this additional change. Its earlier 12/12 evidence applies only to prior head `c0d3464df26126d1f95ee469032b823772da73b3`.
- P9.4 combined review remains OPEN until exact-head checks pass and PRs #347/#348/#349/#357 are reviewed together. No merge or production action. Migration Freeze TRUE; production writes OFF; AI OFF.


### 17.6 P9.4 active-scope record state is now part of the authorization check (2026-12-29)
- Further review found that the earlier `resolveActiveWriteScope` helper verified active profile membership but did not verify `mta_scopes.active=true`. The generic scoped-mutation guard had the same omission. An actor with a still-active membership could therefore present an inactive scope identifier.
- Expanded PR #357 head `ccbe36c6c9ae97aaaaafd54e66963fa6f3e93053` adds a shared `verifyActiveScope` check and applies it both to explicit/inferred create scope resolution and generic scoped mutations. Inactive scope records now fail closed as `SCOPE_DENIED`; lookup failures remain distinct.
- Added a regression contract assertion for active-scope validation. Exact-head CI has just been triggered and is pending; do not claim certification until all required checks complete.
- This closes a source-level authorization gap without a database schema change. No merge or production action. Migration Freeze TRUE; production writes OFF; AI OFF.
