import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const sql=fs.readFileSync("supabase/migrations/20260923041000_mta_audit_hash_chain_v1.sql","utf8");

test("P9.5 audit hash chain declares canonical version and verifier",()=>{
  assert.match(sql,/AUDIT-HASH-v1/);
  assert.match(sql,/mta_audit_canonical_material/);
  assert.match(sql,/mta_audit_before_insert_hash/);
  assert.match(sql,/mta_verify_audit_integrity/);
});

test("P9.5 audit history is immutable",()=>{
  assert.match(sql,/AUDIT_IMMUTABLE_HISTORY/);
  assert.match(sql,/mta_audit_immutable_update/);
  assert.match(sql,/mta_audit_immutable_delete/);
});

test("P9.5 verifier is service-role only",()=>{
  assert.match(sql,/revoke all on function public\.mta_verify_audit_integrity\(\) from public,anon,authenticated/);
  assert.match(sql,/grant execute on function public\.mta_verify_audit_integrity\(\) to service_role/);
});

const sequenceSql=fs.readFileSync("supabase/migrations/20261002040000_mta_audit_sequence_v1.sql","utf8");
const gapFixSql=fs.readFileSync("supabase/migrations/20261229123000_mta_audit_sequence_gap_tolerance_v1.sql","utf8");
const integrationSql=fs.readFileSync("test/p9.5-audit-chain-postgres-integration.sql","utf8");
const workflow=fs.readFileSync(".github/workflows/p9.6-local-reconciliation.yml","utf8");

test("P9.5 writer and verifier use monotonic audit sequence, not caller timestamps",()=>{
  assert.match(sequenceSql,/nextval\('public\.mta_audit_sequence_seq'::regclass\)/);
  assert.match(sequenceSql,/order by audit_sequence desc/);
  assert.match(sequenceSql,/order by audit_sequence asc/);
  assert.match(sequenceSql,/order by audit_sequence asc/);
  assert.match(gapFixSql,/AUDIT_SEQUENCE_NOT_MONOTONIC/);
  assert.match(gapFixSql,/ACTIVE_EPOCH_SEQUENCE_MISSING/);
  assert.match(gapFixSql,/Sequence gaps are valid/);
  assert.doesNotMatch(gapFixSql,/audit_sequence\s*<>\s*v_count|AUDIT_SEQUENCE_GAP_OR_REORDER/);
});

test("P9.5 disposable PostgreSQL integration verifies append, immutability, tamper, and recovery",()=>{
  assert.match(integrationSql,/P95_AUDIT_SEQUENCE_GAP_FIXTURE_NOT_CREATED/);
  assert.match(integrationSql,/nextval\('public\.mta_audit_sequence_seq'::regclass\)/);
  assert.match(integrationSql,/P95_AUDIT_HASH_LINK_INVALID/);
  assert.match(integrationSql,/AUDIT_IMMUTABLE_HISTORY/);
  assert.match(integrationSql,/session_replication_role/);
  assert.match(integrationSql,/P95_AUDIT_TAMPER_NOT_DETECTED/);
  assert.match(integrationSql,/P95_AUDIT_CHAIN_POSTGRES_INTEGRATION_PASS/);
  assert.match(workflow,/test\/p9\.5-audit-chain-postgres-integration\.sql/);
});
