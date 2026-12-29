import test from "node:test";
import assert from "node:assert/strict";
import {
  MTA_READ_REPOSITORY_LIMITS,
  assertDetaineePageSize,
  assertScopedReadContext,
  type DetaineeReadRepository,
  type IdentityReadRepository,
  type MtaActorId,
  type MtaDetaineeId,
  type MtaScopeId,
  type ScopeReadRepository,
} from "../src/application/ports/mta-read-repositories.js";

const actorId = "actor-synthetic" as MtaActorId;
const scopeId = "scope-synthetic" as MtaScopeId;
const detaineeId = "detainee-synthetic" as MtaDetaineeId;

test("P9.6 read repository contracts require explicit actor and scope", () => {
  const context = { actorId, scopeId };
  assertScopedReadContext(context);
  assert.throws(() => assertScopedReadContext({ actorId: "" as MtaActorId, scopeId }), /SCOPED_READ_CONTEXT_REQUIRED/);
});

test("P9.6 detainee pagination has a bounded stable page contract", () => {
  assert.equal(MTA_READ_REPOSITORY_LIMITS.defaultPageSize, 50);
  assert.equal(MTA_READ_REPOSITORY_LIMITS.maxPageSize, 200);
  assert.equal(MTA_READ_REPOSITORY_LIMITS.ordering, "created_at,id");
  assertDetaineePageSize(50);
  assertDetaineePageSize(200);
  for (const invalid of [0, -1, 201, 1.5, Number.NaN]) {
    assert.throws(() => assertDetaineePageSize(invalid), /DETAINEE_PAGE_SIZE_OUT_OF_RANGE/);
  }
});

test("P9.6 read ports expose scoped domain queries and no mutation surface", async () => {
  const identity: IdentityReadRepository = {
    getActiveProfile: async () => null,
    listActiveMemberships: async () => [],
  };
  const scopes: ScopeReadRepository = {
    getActiveScope: async () => null,
  };
  const detainees: DetaineeReadRepository = {
    getById: async (_context, _id) => null,
    listPage: async () => ({ items: [], nextCursor: null, hasMore: false }),
  };

  assert.equal(await identity.getActiveProfile(actorId), null);
  assert.deepEqual(await identity.listActiveMemberships(actorId), []);
  assert.equal(await scopes.getActiveScope({ actorId, scopeId }), null);
  assert.equal(await detainees.getById({ actorId, scopeId }, detaineeId), null);
  assert.deepEqual(await detainees.listPage({ context: { actorId, scopeId }, pageSize: 50 }), {
    items: [], nextCursor: null, hasMore: false,
  });
  assert.equal("create" in detainees, false);
  assert.equal("update" in detainees, false);
  assert.equal("delete" in detainees, false);
});
