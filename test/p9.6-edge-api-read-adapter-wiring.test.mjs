import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const api = readFileSync(new URL("../supabase/functions/mta-api/index.ts", import.meta.url), "utf8");

test("P9.6.7 Edge API composes identity reads through the actor-bound Supabase adapter", () => {
  assert.match(api, /createMtaSupabaseReadRepositories/);
  assert.match(api, /client:supabase as unknown as MtaSupabaseReadClient/);
  assert.match(api, /actorId:user\.id as never/);
  assert.match(api, /readRepositories\.identity\.getCurrentProfile\(\)/);
  assert.doesNotMatch(api, /supabase\.from\("mta_profiles"\)\.select\("id,role,display_name,active,must_change_password/);
});

test("P9.6.7 /me preserves its profile contract and exposes only active memberships", () => {
  const start = api.indexOf('if(resource==="me"){');
  const end = api.indexOf('\n  }', start);
  assert.ok(start >= 0 && end > start);
  const route = api.slice(start, end);
  assert.match(route, /readRepositories\.identity\.listActiveMemberships\(\)/);
  assert.match(route, /profile,role,memberships/);
  assert.match(route, /IDENTITY_MEMBERSHIPS_READ_FAILED/);
  const getPath = route.slice(0, route.indexOf("const admin=createAdminClient()"));
  assert.doesNotMatch(getPath, /createAdminClient\(\)/);
});

test("P9.6.7 identity repository remains request-authenticated, never service-role bound", () => {
  const composition = api.slice(api.indexOf("const supabase=createClient"), api.indexOf('if(resource==="me"){'));
  assert.match(composition, /runtimeConfig\.supabaseAnonKey/);
  assert.match(composition, /Authorization:authorization/);
  assert.match(composition, /createMtaSupabaseReadRepositories/);
  assert.doesNotMatch(composition, /serviceRoleKey/);
});
