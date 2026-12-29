import assert from 'node:assert/strict';
import fs from 'node:fs';

const api=fs.readFileSync('supabase/functions/mta-api/index.ts','utf8');

assert.match(api,/const AUTHZ_POLICY_VERSION="AUTHZ-DB-RLS-v1"/);
assert.match(api,/const MUTATION_ROLE_POLICY=/);
const policyStart=api.indexOf("const MUTATION_ROLE_POLICY={");
const policyEnd=api.indexOf("};",policyStart);
const policy=api.slice(policyStart,policyEnd);
assert.match(policy,/detainees:\{POST:new Set\(\["OWNER","ADMIN","EDITOR"\]\),PATCH:new Set\(\["OWNER","ADMIN","EDITOR"\]\)\}/);
assert.doesNotMatch(policy,/detainees:\{[^}]*DELETE:/);
assert.doesNotMatch(policy,/placements:/);
assert.doesNotMatch(policy,/movements:/);
assert.doesNotMatch(policy,/leaves:/);
assert.doesNotMatch(policy,/documents:/);
assert.match(policy,/blocks:\{POST:new Set\(\["OWNER","ADMIN"\]\)\}/);
assert.match(policy,/rooms:\{POST:new Set\(\["OWNER","ADMIN"\]\)\}/);







assert.match(api,/const authorizeGenericMutation=async/);
assert.match(api,/return denyAuthorization\("PERMISSION_DENIED"\)/);
assert.match(api,/return denyAuthorization\("SCOPE_DENIED"\)/);
assert.doesNotMatch(api,/if\(role==="OWNER"\|\|role==="ADMIN"\) return allowAuthorization\(\)/);
assert.match(api,/\.eq\("scope_id",requestedScopeId\)/);
assert.match(api,/\.eq\("active",true\)\.maybeSingle\(\)/);
assert.match(api,/if\(method!=="POST" && requestedScopeId!==currentScopeId\)/);
assert.match(api,/RESOURCE_SCOPE_REBIND_DENIED/);
assert.match(api,/return denyAuthorization\("SCOPE_REQUIRED"\)/);
assert.match(api,/return allowAuthorization\(\)/);

const authzPos=api.indexOf('const authorizationDecision=await authorizeGenericMutation');
const mutationPos=api.indexOf('const {data,error}=await admin.rpc("mta_execute_idempotent_mutation"');
assert.ok(authzPos>=0,'generic mutation must have an authorization decision');
assert.ok(mutationPos>authzPos,'authorization must execute before the durable mutation RPC');

assert.match(api,/policyVersion:authorizationDecision\.policyVersion/);
assert.match(api,/authorization\.denied/);

console.log('P1 authorization-kernel regression contract PASS');
console.log('Role policy source: existing Supabase RLS mutation policies');
console.log('Scope policy: authenticated profile scope for scoped resources');
console.log('Generic service-role mutation cannot execute before authorization decision');

const adapter=fs.readFileSync('web/mta-production-state-adapter-v1.js','utf8');
assert.match(adapter,/const key=String\(idempotencyKey\|\|'\'\)\.trim\(\)/);
assert.doesNotMatch(adapter,/idempotencyKey\|\|\(['"](?:DETAINEE|MOVE_DETAINEE)/);
assert.doesNotMatch(adapter,/backupId\|\|crypto\.randomUUID/);
console.log('P1 client idempotency-key strictness PASS');


// Behavioral authorization contract: execute the actual helper extracted from
// the Edge Function with a deterministic Supabase query-builder test double.
import vm from 'node:vm';
import test from 'node:test';

const extractFunction=(source,name,nextMarker)=>{
  const start=source.indexOf('const '+name+'=async');
  const end=source.indexOf(nextMarker,start);
  assert.ok(start>=0 && end>start,name+' source boundary exists');
  return source.slice(start,end).trim().replace(/;\s*$/,'');
};
const authzPolicySource=api.slice(api.indexOf('const AUTHZ_POLICY_VERSION='),api.indexOf('const normalizeIdentityText='));
const authzFunctionSource=extractFunction(api,'authorizeGenericMutation','\n\nDeno.serve');
const authorize=vm.runInNewContext(authzPolicySource+'\n'+authzFunctionSource+'\nauthorizeGenericMutation',{});

const makeAdmin=({detainees=[],resources={},memberships=[],scopes=[{id:scopeA,active:true}]}={})=>({
  from(table){
    const rows=table==='mta_detainees'?detainees:table==='mta_profile_scopes'?memberships:table==='mta_scopes'?scopes:(resources[table]||[]);
    const filters=[];
    const query={
      select(){return query;},
      eq(column,value){filters.push([column,value]);return query;},
      async maybeSingle(){
        const found=rows.filter(row=>filters.every(([key,value])=>row[key]===value));
        return {data:found[0]||null,error:null};
      }
    };
    return query;
  }
});
const scopeA='scope-a',scopeB='scope-b',actor='actor-owner',detainee='detainee-a';
const scopedDetainee={id:detainee,scope_id:scopeA};
const member={profile_id:actor,scope_id:scopeA,active:true};
const authInput=(overrides={})=>({
  admin:makeAdmin({detainees:[scopedDetainee],memberships:[member]}),
  userId:actor,role:'OWNER',resource:'detainees',method:'POST',id:null,
  body:{scope_id:scopeA},...overrides
});

test('generic scoped authorization permits POST only with exact active membership',async()=>{
  const result=await authorize(authInput());
  assert.equal(result.allowed,true);
  assert.equal(result.reasonCode,'ALLOW');
});
test('generic scoped authorization denies POST without membership, including OWNER and ADMIN',async()=>{
  for(const role of ['OWNER','ADMIN','EDITOR']){
    const result=await authorize(authInput({role,admin:makeAdmin({detainees:[scopedDetainee],memberships:[]})}));
    assert.equal(result.allowed,false,role);
    assert.equal(result.reasonCode,'SCOPE_DENIED',role);
  }
});
test('generic scoped authorization permits same-scope PATCH after persisted scope lookup',async()=>{
  const result=await authorize(authInput({
    method:'PATCH',id:detainee,body:{name:'Updated synthetic record'}
  }));
  assert.equal(result.allowed,true);
});
test('generic scoped authorization rejects cross-scope and null-to-scope detainee rebind',async()=>{
  for(const current of [scopedDetainee,{id:detainee,scope_id:null}]){
    const result=await authorize(authInput({
      method:'PATCH',id:detainee,body:{scope_id:scopeB},
      admin:makeAdmin({detainees:[current],memberships:[member]})
    }));
    assert.equal(result.allowed,false);
    assert.equal(result.reasonCode,'RESOURCE_SCOPE_REBIND_DENIED');
  }
});
test('generic scoped authorization denies revoked membership on PATCH',async()=>{
  const result=await authorize(authInput({
    method:'PATCH',id:detainee,body:{name:'Updated'},
    admin:makeAdmin({detainees:[scopedDetainee],memberships:[{...member,active:false}]})
  }));
  assert.equal(result.allowed,false);
  assert.equal(result.reasonCode,'SCOPE_DENIED');
});
test('generic policy denies unsupported related-resource PATCH before rebind logic',async()=>{
  const result=await authorize(authInput({
    resource:'placements',method:'PATCH',id:'placement-a',
    body:{detainee_id:'detainee-b'},
    admin:makeAdmin({
      detainees:[scopedDetainee,{id:'detainee-b',scope_id:scopeB}],
      resources:{mta_placements:[{id:'placement-a',detainee_id:detainee}]},
      memberships:[member]
    })
  }));
  assert.equal(result.allowed,false);
  assert.equal(result.reasonCode,'RESOURCE_ACTION_DENIED');
});
test('generic policy denies unsupported NULL-related-resource PATCH',async()=>{
  const result=await authorize(authInput({
    resource:'placements',method:'PATCH',id:'placement-null',
    body:{detainee_id:detainee},
    admin:makeAdmin({
      detainees:[scopedDetainee],
      resources:{mta_placements:[{id:'placement-null',detainee_id:null}]},
      memberships:[member]
    })
  }));
  assert.equal(result.allowed,false);
  assert.equal(result.reasonCode,'RESOURCE_ACTION_DENIED');
});
test('generic mutation policy denies unsupported related-resource POST before scope resolution',async()=>{
  const result=await authorize(authInput({
    resource:'placements',method:'POST',body:{},
    admin:makeAdmin({detainees:[scopedDetainee],memberships:[member]})
  }));
  assert.equal(result.allowed,false);
  assert.equal(result.reasonCode,'RESOURCE_ACTION_DENIED');
});


test('Block and Room creation resolve a bounded active scope membership',()=>{
  assert.match(api,/const resolveActiveWriteScope=async/);
  assert.match(api,/\.eq\("profile_id",userId\)\.eq\("active",true\)/);
  assert.match(api,/const result=await base\.limit\(2\)/);
  assert.match(api,/base\.eq\("scope_id",requestedScopeId\)\.maybeSingle\(\)/);
  assert.match(api,/error:"SCOPE_SELECTION_REQUIRED"/);
  assert.match(api,/resolveActiveWriteScope\(\{admin,userId:user\.id,requestedScopeId:body\?\.scope_id\?\?null\}\)/);
  assert.match(api,/if\(resource==="blocks"&&req\.method==="POST"\)\{\s*body=\{\.\.\.body,scope_id:canonicalScopeId\};/);
});
test('Room creation requires an active Block in the same canonical scope',()=>{
  const roomStart=api.indexOf('if(resource==="rooms"&&req.method==="POST")');
  const roomEnd=api.indexOf('if(req.method==="POST" && resource==="movements"',roomStart);
  const roomPath=api.slice(roomStart,roomEnd);
  assert.ok(roomStart>=0&&roomEnd>roomStart);
  assert.match(roomPath,/\.eq\("id",blockId\)\.single\(\)/);
  assert.match(roomPath,/block\.data\.scope_id!==canonicalScopeId/);
  assert.match(roomPath,/String\(block\.data\.status\|\|""\)\.toUpperCase\(\)!=="ACTIVE"/);
  assert.match(roomPath,/body=\{\.\.\.body,scope_id:canonicalScopeId\}/);
});
test('Block and Room generic PATCH/DELETE are closed in favor of master commands',()=>{
  assert.match(api,/if\(\(resource==="blocks"\|\|resource==="rooms"\)&&\(req\.method==="PATCH"\|\|req\.method==="DELETE"\)\)/);
});


// Behavioral contract for deterministic scope resolution on master-data creation.
const scopeResolverStart=api.indexOf('const verifyActiveScope=');
const scopeResolverEnd=api.indexOf('const normalizeIdentityText=',scopeResolverStart);
assert.ok(scopeResolverStart>=0&&scopeResolverEnd>scopeResolverStart,'active scope resolver source boundary exists');
const scopeResolverSource=api.slice(scopeResolverStart,scopeResolverEnd);
const resolveScope=vm.runInNewContext(scopeResolverSource+'\nresolveActiveWriteScope',{});
const makeScopeAdmin=(memberships,scopes=memberships.map(row=>({id:row.scope_id,active:true})))=>({from(table){const rows=table==='mta_profile_scopes'?memberships:table==='mta_scopes'?scopes:[];const filters=[];let max=Infinity;const found=()=>rows.filter(r=>filters.every(([k,v])=>r[k]===v));const q={select(){return q;},eq(k,v){filters.push([k,v]);return q;},limit(n){max=n;return q;},maybeSingle(){return Promise.resolve({data:found()[0]||null,error:null});},then(resolve,reject){return Promise.resolve({data:found().slice(0,max),error:null}).then(resolve,reject);}};return q;}});
test('scope resolver infers only a single active membership',async()=>{
  const result=await resolveScope({admin:makeScopeAdmin([{profile_id:actor,scope_id:scopeA,active:true}]),userId:actor});
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{ok:true,scopeId:scopeA});
});
test('scope resolver requires explicit selection for multiple active memberships',async()=>{
  const rows=[{profile_id:actor,scope_id:scopeA,active:true},{profile_id:actor,scope_id:scopeB,active:true}];
  const missing=await resolveScope({admin:makeScopeAdmin(rows),userId:actor});
  assert.deepEqual(JSON.parse(JSON.stringify(missing)),{ok:false,error:'SCOPE_SELECTION_REQUIRED'});
  const selected=await resolveScope({admin:makeScopeAdmin(rows),userId:actor,requestedScopeId:scopeB});
  assert.deepEqual(JSON.parse(JSON.stringify(selected)),{ok:true,scopeId:scopeB});
});
test('scope resolver denies unassigned scope and rejects actors with no active membership',async()=>{
  const rows=[{profile_id:actor,scope_id:scopeA,active:true}];
  const denied=await resolveScope({admin:makeScopeAdmin(rows),userId:actor,requestedScopeId:scopeB});
  const absent=await resolveScope({admin:makeScopeAdmin([]),userId:actor});
  assert.deepEqual(JSON.parse(JSON.stringify(denied)),{ok:false,error:'SCOPE_DENIED'});
  assert.deepEqual(JSON.parse(JSON.stringify(absent)),{ok:false,error:'SCOPE_REQUIRED'});
});
test('master-data create route no longer chooses an arbitrary first membership',()=>{
  const start=api.indexOf('if(["blocks","rooms","detainees"].includes(resource))');
  const end=api.indexOf('if(resource==="detainees" && req.method==="POST")',start);
  const createPath=api.slice(start,end);
  assert.ok(start>=0&&end>start);
  assert.match(createPath,/resolveActiveWriteScope\(\{admin,userId:user\.id,requestedScopeId:body\?\.scope_id\?\?null\}\)/);
  assert.doesNotMatch(createPath,/limit\(1\)\.maybeSingle\(\)/);
});

test('scope resolver verifies an explicitly selected membership beyond the ambiguity sample',async()=>{
  const rows=[scopeA,scopeB,'scope-c'].map(scope_id=>({profile_id:actor,scope_id,active:true}));
  const result=await resolveScope({admin:makeScopeAdmin(rows),userId:actor,requestedScopeId:'scope-c'});
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{ok:true,scopeId:'scope-c'});
});

test('generic scoped authorization denies an inactive scope despite active membership',async()=>{
  const result=await authorize(authInput({
    admin:makeAdmin({detainees:[scopedDetainee],memberships:[member],scopes:[{id:scopeA,active:false}]})
  }));
  assert.equal(result.allowed,false);
  assert.equal(result.reasonCode,'SCOPE_DENIED');
});
test('scope resolver denies inactive scope despite active membership',async()=>{
  const rows=[{profile_id:actor,scope_id:scopeA,active:true}];
  const result=await resolveScope({admin:makeScopeAdmin(rows,[{id:scopeA,active:false}]),userId:actor});
  assert.deepEqual(JSON.parse(JSON.stringify(result)),{ok:false,error:'SCOPE_DENIED'});
});
