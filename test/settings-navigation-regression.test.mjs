import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const admin=fs.readFileSync("web/admin-settings-v9.js","utf8");
const shell=fs.readFileSync("web/mta-unified-shell-v2.js","utf8");
const runtime=fs.readFileSync("web/mta-app-runtime-full.js","utf8");
const index=fs.readFileSync("web/index.html","utf8");
const desktop=fs.readFileSync("web/desktop-shell-v2.js","utf8");

test("master block create form satisfies canonical block input contract",()=>{
  assert.match(admin,/id="p9bcode"[^>]*required/);
  assert.match(admin,/createBlock\(d,\{code,name,status\}\)/);
  assert.match(admin,/Kode dan nama blok wajib diisi/);
});

test("settings navigation handler is exposed before unified shell routing",()=>{
  assert.match(admin,/window\.p9openSettings=\(\)=>settings\(\)/);
  assert.match(admin,/async function settings\(\)/);
  assert.match(admin,/mtaProductionApi\?\.get\?\.\('me'\)/);
  assert.match(admin,/identity\?\.profile\?\.role\|\|identity\?\.role/);
  assert.match(admin,/effectiveRole/);
  assert.match(admin,/UNVERIFIED/);
  assert.match(runtime,/admin-settings-v9\.js/);
  assert.match(runtime,/mta-unified-shell-v2\.js\?v=15/);
});

test("unified shell preserves administrator settings route",()=>{
  assert.match(shell,/v==='p9settings'&&typeof window\.p9openSettings==='function'/);
  assert.match(shell,/window\.p9openSettings\(\)/);
});

test("settings route is not left to legacy renderer",()=>{
  assert.doesNotMatch(shell,/if\(v==='p9settings'\)[^{}]*return originalShow/);
});

test("all navigation menus receive deterministic SVG icon contract",()=>{
  for (const view of [
    "dashboard","detainee","placement","movement","leave","documents","audit","p9settings",
    "monitor","ops-queue","qr-center","camera-scan","room-ops","reports"
  ]) assert.ok(shell.includes(view+":" ) || shell.includes("'"+view+"'") || shell.includes('"'+view+'"'));
  assert.match(shell,/NAV_ICONS=/);
  assert.match(shell,/function ensureNavIcon\(b\)/);
  assert.match(shell,/class="mta-nav-icon"/);
  assert.match(shell,/installNavIconStyle\(\)/);
});

test("detainee CRUD has one authoritative runtime owner",()=>{
  const core=fs.readFileSync("web/mta-app-runtime-full.js","utf8");
  const guard=fs.readFileSync("web/master-room-guard-v10.js","utf8");
  const admin=fs.readFileSync("web/admin-settings-v9.js","utf8");
  assert.match(core,/MTA_DETAINEE_CRUD_OWNER='CORE_RUNTIME_V2'/);
  assert.doesNotMatch(guard,/^\s*window\.addDetainee\s*=/m);
  assert.doesNotMatch(admin,/^\s*window\.addDetainee\s*=/m);
});

test("sidebar navigation is canonical and duplicate-free by source contract",()=>{
  const roomOps=fs.readFileSync("web/room-ops-v9.js","utf8");
  const preview5=fs.readFileSync("web/preview-v5.js","utf8");
  const preview6=fs.readFileSync("web/preview-v6.js","utf8");
  assert.doesNotMatch(roomOps,/id='p9rooms'|data-view='p9rooms'/);
  assert.doesNotMatch(preview5,/p5m.*Monitor.*p5monitor/);
  assert.doesNotMatch(preview6,/p6r.*Room Ops.*p6rooms/);
  assert.match(shell,/nav\('scan-center','Scan Center','scan'\)/);
  assert.match(shell,/nav\('leave-qr','Leave QR','leave'\)/);
  assert.match(shell,/nav\('room-ops','Room Ops','room'\)/);
  assert.match(desktop,/NAV_ORDER=\[/);
  assert.match(desktop,/groupNav\(nav\)/);
});

test("Data Statistik is wired through index and desktop navigation",()=>{
  assert.match(index,/data-view="detainee-statistics">Data Statistik<\/button>/);
  assert.match(index,/detainee-statistics-v1\.js\?v=1/);
  assert.match(index,/data-statistics-report-v1\.js\?v=1/);
  assert.match(desktop,/'detainee-statistics':'DATA & PENEMPATAN'/);
  assert.match(desktop,/'detainee-statistics'/);
  assert.match(desktop,/NAV_ORDER=\[[\s\S]*'detainee-statistics'/);
});


test("production settings authorization uses verified server profile role, not local adminSettings.role",()=>{
  const start=admin.indexOf("async function settings(){");
  const end=admin.indexOf("window.p9openSettings",start);
  const body=admin.slice(start,end);
  assert.match(body,/mtaProductionStateAdapter\?\.isProduction\?\.\(\)===true/);
  assert.match(body,/effectiveRole='';\s*try\{/);
  assert.match(body,/mtaProductionApi\?\.get\?\.\('me'\)/);
  assert.match(body,/identity\?\.profile\?\.role\|\|identity\?\.role\|\|''/);
  assert.match(body,/effectiveRole=String\(identity\?\.profile\?\.role\|\|identity\?\.role\|\|''\)\.toUpperCase\(\)/);
  assert.match(body,/if\(!\['OWNER','ADMIN'\]\.includes\(effectiveRole\)\)/);
});


test("settings role resolver matches the canonical /me response envelope",()=>{
  const edge=fs.readFileSync("supabase/functions/mta-api/index.ts","utf8");
  assert.match(edge,/return json\(req,\{ok:true,user:\{id:user\.id,email:user\.email\},profile,role,memberships\}\)/);
  assert.match(admin,/identity\?\.profile\?\.role\|\|identity\?\.role/);
});
