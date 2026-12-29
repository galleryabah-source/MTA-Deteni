import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("GET /me exposes only the authenticated actor's active scope memberships", () => {
  const api = read("supabase/functions/mta-api/index.ts");
  assert.match(api, /from\("mta_profile_scopes"\)\.select\("scope_id"\)\.eq\("profile_id",user\.id\)\.eq\("active",true\)/);
  assert.match(api, /from\("mta_scopes"\)\.select\("id,code,name"\)\.in\("id",scopeIds\)\.eq\("active",true\)/);
  assert.match(api, /role,activeScopes/);
  assert.match(api, /ACTIVE_SCOPE_LOOKUP_FAILED/);
});

test("production hydration preserves active scopes for create-form selection", () => {
  const adapter = read("web/mta-production-state-adapter-v1.js");
  assert.match(adapter, /activeScopes:Array\.isArray\(me\.activeScopes\)/);
  assert.match(adapter, /scopeId,correlationId,requestId,idempotencyKey/);
  assert.match(adapter, /clean\.scope_id=String\(scopeId\)\.trim\(\)/);
});

test("detainee create form selects a scope only for new records and forwards it", () => {
  const runtime = read("web/mta-app-runtime-full.js");
  assert.match(runtime, /name="scopeId" required/);
  assert.match(runtime, /name="scopeId" value=/);
  assert.match(runtime, /scopeId=String\(f\.get\('scopeId'\)\|\|''\)/);
  assert.match(runtime, /roomId:placementId,scopeId,identityDecision,idempotencyKey/);
});

test("Block creation sends explicit scope and Room creation derives scope from its selected Block", () => {
  const admin = read("web/admin-settings-v9.js");
  const commands = read("web/mta-domain-commands-v2.js");
  assert.match(admin, /id="p9bscope" required/);
  assert.match(admin, /createBlock\(d,\{code,name,status,scopeId\}\)/);
  assert.match(commands, /scope_id:String\(o\.scopeId\)\.trim\(\)/);
  assert.match(commands, /scope_id:String\(block\.scopeId\|\|o\.scopeId\)/);
});

test("scope choices remain presentation data; server still resolves and overwrites canonical scope", () => {
  const api = read("supabase/functions/mta-api/index.ts");
  assert.match(api, /resolveActiveWriteScope\(\{admin,userId:user\.id,requestedScopeId:body\?\.scope_id\?\?null\}\)/);
  assert.match(api, /body=\{\.\.\.body,scope_id:canonicalScopeId\}/);
  assert.match(api, /SCOPE_SELECTION_REQUIRED/);
});

test("scope selection is limited to create operations and single-scope users are auto-selected", () => {
  const runtime = read("web/mta-app-runtime-full.js");
  const admin = read("web/admin-settings-v9.js");
  assert.match(runtime, /\$\{!existing\?scopeOptions:''\}/);
  assert.match(runtime, /activeScopes\.length===1/);
  assert.match(admin, /scopes\.length>1\?/);
  assert.match(admin, /String\(scopes\[0\]\?\.id\|\|''\)/);
});

test("admin configuration requires an explicit active scope for multi-scope users", () => {
  const api = read("supabase/functions/mta-api/index.ts");
  const adapter = read("web/mta-production-state-adapter-v1.js");
  const admin = read("web/admin-settings-v9.js");
  const routeStart = api.indexOf('if(resource==="admin-config"){');
  const routeEnd = api.indexOf('if(resource==="ai-config"){', routeStart);
  assert.ok(routeStart >= 0 && routeEnd > routeStart);
  const route = api.slice(routeStart, routeEnd);
  assert.match(route, /url\.searchParams\.get\("scope_id"\)/);
  assert.match(route, /body\?\.scope_id/);
  assert.match(route, /resolveActiveWriteScope\(\{admin,userId:user\.id,requestedScopeId\}\)/);
  assert.doesNotMatch(route, /\.limit\(1\)\.maybeSingle\(\)/);
  assert.match(adapter, /loadAdminConfig\(scopeId\)/);
  assert.match(adapter, /query:'\?scope_id='/);
  assert.match(adapter, /body:\{scope_id:selectedScopeId,settings\}/);
  assert.match(adapter, /requestBody=\{\.\.\.body,scope_id:selectedScopeId\}/);
  assert.match(admin, /id="p9adminScope"/);
  assert.match(admin, /window\.p9selectAdminScope\(this\.value\)/);
  assert.match(admin, /loadAdminConfig\?\.\(id\)/);
});

test("scope authorization rejects inactive scope records even when membership is active", () => {
  const api = read("supabase/functions/mta-api/index.ts");
  assert.match(api, /const verifyActiveScope=async\(\{admin,scopeId\}\)/);
  assert.match(api, /from\("mta_scopes"\)\.select\("id"\)\.eq\("id",scopeId\)\.eq\("active",true\)/);
  assert.match(api, /return verifyActiveScope\(\{admin,scopeId:result\.data\.scope_id\}\)/);
  assert.match(api, /const activeScope=await verifyActiveScope\(\{admin,scopeId:requestedScopeId\}\)/);
  assert.match(api, /if\(!activeScope\.ok\) return denyAuthorization/);
});
