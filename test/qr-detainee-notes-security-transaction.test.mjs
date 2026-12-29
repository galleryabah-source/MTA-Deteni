import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");

test("health records allow OWNER, ADMIN, EDITOR, and HEALTHCARE while scope remains enforced", async () => {
  const api = await read("supabase/functions/mta-api/index.ts");
  const migration = await read("supabase/migrations/20261013090000_mta_detainee_activity_health_records_v1.sql");
  const hardening = await read("supabase/migrations/20261229110000_mta_detainee_notes_scope_membership_hardening.sql");
  assert.match(api, /kind==="HEALTH"&&!new Set\(\["OWNER","ADMIN","EDITOR","HEALTHCARE"\]\)\.has\(role\)/);
  assert.match(migration, /p_note_kind='HEALTH' and v_profile\.role not in \('OWNER','ADMIN','EDITOR','HEALTHCARE'\)/);
  assert.match(api, /mta_profile_scopes/);
  assert.match(api, /RBAC_HEALTH_RECORD_ACCESS_DENIED/);
  assert.match(api, /DETAINEE_SCOPE_DENIED/);
  assert.doesNotMatch(api, /if\(!new Set\(\["OWNER","ADMIN"\]\)\.has\(role\)\)\s*\{\s*const membership/);
  assert.match(api, /\.eq\("scope_id",target\.data\.scope_id\).*?\.eq\("active",true\)/s);
  assert.match(hardening, /if not exists \\(\\s*select 1 from public\\.mta_profile_scopes ps[\\s\\S]*?ps\\.profile_id=p_actor_user_id[\\s\\S]*?ps\\.scope_id=v_detainee\\.scope_id[\\s\\S]*?ps\\.active=true[\\s\\S]*?\\) then raise exception 'DNOTE_SCOPE_DENIED'/);
  assert.doesNotMatch(hardening, /v_profile\.role not in \('OWNER','ADMIN'\) and not exists/);
});

test("note persistence remains fail-closed until the server release gate is enabled", async () => {
  const api = await read("supabase/functions/mta-api/index.ts");
  assert.match(api, /const productionWritesEnabled=\(\)=>runtimeConfig\.productionWritesEnabled/);
  assert.match(api, /loadMtaRuntimeConfig\(\(name\)=>Deno\.env\.get\(name\)\)/);
  assert.match(api, /"Cache-Control":"no-store, private"/, "sensitive detainee and health API responses must not be cached");
  assert.match(api, /if\(!productionWritesEnabled\(\)\) return json\(req,\{ok:false,error:"DETAINEE_NOTES_WRITE_LOCKED"\},423/);
});

test("note, audit, outbox, and idempotency response share one SQL transaction", async () => {
  const migration = await read("supabase/migrations/20261013090000_mta_detainee_activity_health_records_v1.sql");
  assert.match(migration, /current_setting\(\x27request\.jwt\.claims\x27, true\)/, "SECURITY DEFINER RPC must recognize modern PostgREST JWT claims");
  assert.match(migration, /(?:^|\n)begin;/);
  assert.match(migration, /insert into public\.mta_detainee_activity_notes/);
  assert.match(migration, /insert into public\.mta_detainee_health_records/);
  assert.match(migration, /insert into public\.mta_audit_events/);
  assert.match(migration, /insert into mta_internal\.outbox_events/);
  assert.match(migration, /update mta_internal\.idempotency_keys set response=v_response/);
  assert.match(migration, /revoke all on function public\.mta_create_detainee_note_transaction[\s\S]*?from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\.mta_create_detainee_note_transaction[\s\S]*?to service_role/);
  assert.match(migration, /commit;\s*$/);
});

test("health-record table is not directly readable or writable by client roles", async () => {
  const migration = await read("supabase/migrations/20261013090000_mta_detainee_activity_health_records_v1.sql");
  assert.match(migration, /alter table public\.mta_detainee_health_records enable row level security/);
  assert.match(migration, /revoke all on public\.mta_detainee_health_records from (?:public, )?anon, authenticated/);
  assert.match(migration, /grant select, insert on public\.mta_detainee_health_records to service_role/);
});

test("database failures are surfaced; the QR note path does not persist synthetic fallback records", async () => {
  const adapter = await read("web/mta-production-state-adapter-v1.js");
  const shell = await read("web/mta-unified-shell-v2.js");
  assert.match(adapter, /if\(!isProduction\(\)\)throw new Error\('PRODUCTION_DATABASE_REQUIRED'\)/);
  assert.match(adapter, /return request\('detainee-notes'/);
  assert.match(shell, /Penyimpanan catatan dinonaktifkan; tidak ada data synthetic yang ditulis/);
  assert.match(shell, /Gagal menyimpan catatan:/);
  assert.match(shell, /Gagal menyimpan rekam kesehatan:/);
});

test("SQL transaction rejects NULL note kind and subtype values explicitly", async () => {
  const migration = await read("supabase/migrations/20261013090000_mta_detainee_activity_health_records_v1.sql");
  assert.match(migration, /p_note_kind is null or p_note_kind not in \('ACTIVITY','HEALTH'\)/);
  assert.match(migration, /p_note_type is null or p_note_type not in \('ACTIVITY','CONDITION','INCIDENT'\)/);
  assert.match(migration, /p_exam_type is null or p_exam_type not in \('OBSERVATION','EXAMINATION','FOLLOW_UP','REFERRAL'\)/);
});

test("detainee-notes successful API response keeps request/correlation identifiers in headers, not JSON body", async () => {
  const api = await read("supabase/functions/mta-api/index.ts");
  assert.match(api, /return json\(req,\{ok:true,resource,kind,data,replayed:!!data\?\.replayed\},data\?\.replayed\?200:201,\{requestId:requestIdNote,correlationId:correlationIdNote\}\)/);
  assert.doesNotMatch(api, /return json\(req,\{ok:true,resource,kind,data,replayed:!!data\?\.replayed,requestId:requestIdNote,correlationId:correlationIdNote\}/);
});
