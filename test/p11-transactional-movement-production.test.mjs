import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const migration=fs.readFileSync("supabase/migrations/20260927123000_mta_transactional_movement_v1.sql","utf8");
const edge=fs.readFileSync("supabase/functions/mta-api/index.ts","utf8");

test("P11 movement transaction is one canonical database command",()=>{
  assert.match(migration,/execute_movement_transaction/);
  assert.match(migration,/for update/);
  assert.match(migration,/mta_movements/);
  assert.match(migration,/mta_placements/);
  assert.match(migration,/mta_audit_events/);
  assert.match(migration,/outbox_events/);
  assert.match(migration,/idempotency_keys/);
  assert.match(migration,/P11_ROOM_CAPACITY_EXCEEDED/);
  assert.match(migration,/P11_ROOM_SCOPE_MISMATCH/);
  assert.match(migration,/P11_SAME_ROOM/);
});

test("P11 production API exposes explicit MOVE_DETAINEE command",()=>{
  assert.match(edge,/resource==="movements" && body\?\.command==="MOVE_DETAINEE"/);
  assert.match(edge,/mta_execute_movement_transaction/);
  assert.match(edge,/P11_IDEMPOTENCY_CONFLICT/);
  assert.match(edge,/ROOM_CAPACITY_EXCEEDED/);
});

const hardening=fs.readFileSync("supabase/migrations/20261229111000_mta_movement_replay_scope_authorization_hardening.sql","utf8");

test("P9.6.10 validates actor and exact active scope before idempotency replay",()=>{
  const actorPos=hardening.indexOf("select * into a from public.mta_profiles");
  const detaineePos=hardening.indexOf("select * into d from public.mta_detainees");
  const scopePos=hardening.indexOf("if not exists(select 1 from public.mta_profile_scopes");
  const replayPos=hardening.indexOf("select * into e from mta_internal.idempotency_keys");
  assert.ok(actorPos>=0 && detaineePos>actorPos && scopePos>detaineePos && replayPos>scopePos,
    "actor, detainee, and scope validation must precede idempotency replay lookup");
  assert.match(hardening,/ps\.profile_id=p_actor_user_id and ps\.scope_id=d\.scope_id and ps\.active=true/);
  assert.doesNotMatch(hardening,/a\.role not in \('OWNER','ADMIN'\) and not exists/);
  assert.match(hardening,/P11_DETAINEE_SCOPE_DENIED/);
});

test("P9.6.10 restricts internal movement transaction execution to service_role",()=>{
  assert.match(hardening,/revoke all on function mta_internal\\.execute_movement_transaction\\(text,text,uuid,uuid,uuid,text,text,text,text,timestamptz\\) from public, anon, authenticated/);
  assert.match(hardening,/grant execute on function mta_internal\\.execute_movement_transaction\\(text,text,uuid,uuid,uuid,text,text,text,text,timestamptz\\) to service_role/);
  assert.match(hardening,/revoke all on function public\\.mta_execute_movement_transaction\\(text,text,uuid,uuid,uuid,text,text,text,text,timestamptz\\) from public, anon, authenticated/);
});
