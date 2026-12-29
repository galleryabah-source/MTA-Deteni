import test from "node:test";
import assert from "node:assert/strict";
import { listDetaineesPage } from "../src/application/queries/list-detainees-page.ts";
import type { DetaineeReadRepository, ScopedReadContext } from "../src/application/ports/mta-read-repositories.ts";

const context = {
  actorId: "11111111-1111-4111-8111-111111111111" as never,
  scopeId: "22222222-2222-4222-8222-222222222222" as never,
} satisfies ScopedReadContext;

function fakeRepository() {
  const calls: unknown[] = [];
  const repository = {
    getById: async () => null,
    listPage: async (query: unknown) => {
      calls.push(query);
      return { items: [], nextCursor: null, hasMore: false };
    },
  } as unknown as DetaineeReadRepository;
  return { repository, calls };
}

test("P9.6.9-A passes explicit server-resolved context and default bounded page size", async () => {
  const { repository, calls } = fakeRepository();
  const result = await listDetaineesPage({ repository, context });
  assert.deepEqual(result, { items: [], nextCursor: null, hasMore: false });
  assert.deepEqual(calls, [{
    context,
    pageSize: 50,
    after: null,
  }]);
});

test("P9.6.9-A preserves caller-supplied explicit cursor and bounded page size", async () => {
  const { repository, calls } = fakeRepository();
  const after = { createdAt: "2026-12-01T00:00:00.000Z", id: "33333333-3333-4333-8333-333333333333" };
  await listDetaineesPage({ repository, context, request: { pageSize: 25, after } });
  assert.deepEqual(calls[0], { context, pageSize: 25, after });
});

test("P9.6.9-A rejects out-of-range page sizes before repository access", async () => {
  const { repository, calls } = fakeRepository();
  await assert.rejects(
    () => listDetaineesPage({ repository, context, request: { pageSize: 201 } }),
    /DETAINEE_PAGE_SIZE_OUT_OF_RANGE/,
  );
  assert.equal(calls.length, 0);
});

test("P9.6.9-A rejects missing trusted scope context before repository access", async () => {
  const { repository, calls } = fakeRepository();
  await assert.rejects(
    () => listDetaineesPage({ repository, context: { actorId: "" as never, scopeId: "" as never } }),
    /SCOPED_READ_CONTEXT_REQUIRED/,
  );
  assert.equal(calls.length, 0);
});

test("P9.6.9-A rejects malformed cursor before repository access", async () => {
  const { repository, calls } = fakeRepository();
  await assert.rejects(
    () => listDetaineesPage({ repository, context, request: { after: { createdAt: " ", id: "" } } }),
    /DETAINEE_CURSOR_INVALID/,
  );
  assert.equal(calls.length, 0);
});
