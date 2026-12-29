import test from "node:test";
import assert from "node:assert/strict";
import {
  createMtaSupabaseReadRepositories,
  type MtaSupabaseReadClient,
} from "../src/infrastructure/supabase/mta-supabase-read-repositories.js";

const ACTOR = "11111111-1111-4111-8111-111111111111";
const SCOPE = "22222222-2222-4222-8222-222222222222";
const DETAINEE = "33333333-3333-4333-8333-333333333333";

type Result = { data: unknown; error: unknown };
type QueryRecord = { table: string; filters: Array<[string, string, string | boolean]>; orders: Array<[string, boolean]>; limit?: number; columns?: string };

class FakeQuery {
  filters: QueryRecord["filters"] = [];
  orders: QueryRecord["orders"] = [];
  maxRows = Number.POSITIVE_INFINITY;
  columns = "";
  constructor(private readonly owner: FakeSupabase, private readonly table: string) {}
  select(columns: string) { this.columns = columns; return this; }
  eq(column: string, value: string | boolean) { this.filters.push(["eq", column, value]); return this; }
  gt(column: string, value: string) { this.filters.push(["gt", column, value]); return this; }
  or(filters: string) { this.filters.push(["or", "expression", filters]); return this; }
  order(column: string, options: { ascending: boolean }) { this.orders.push([column, options.ascending]); return this; }
  limit(count: number) { this.maxRows = count; return this; }
  private resolve(): Result {
    this.owner.queries.push({ table: this.table, filters: [...this.filters], orders: [...this.orders], limit: this.maxRows, columns: this.columns });
    const rows = (this.owner.rows[this.table] || []).filter((row) => this.filters.every(([kind, key, value]) => {
      if (kind === "eq") return row[key] === value;
      if (kind === "gt") return String(row[key]) > String(value);
      return true;
    })).slice(0, this.maxRows);
    return { data: rows, error: null };
  }
  maybeSingle(): Promise<Result> { return Promise.resolve(this.resolve()).then((r) => ({ data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error })); }
  then<TResult1 = Result, TResult2 = never>(
    onfulfilled?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return Promise.resolve(this.resolve()).then(onfulfilled, onrejected);
  }
}

class FakeSupabase implements MtaSupabaseReadClient {
  queries: QueryRecord[] = [];
  rows: Record<string, Record<string, unknown>[]> = {};
  from(table: string) { return new FakeQuery(this, table); }
}

function fixture() {
  const client = new FakeSupabase();
  client.rows.mta_profiles = [{
    id: ACTOR, role: "EDITOR", display_name: "Synthetic User", active: true,
    must_change_password: false, password_changed_at: null, password_reset_at: null,
  }];
  client.rows.mta_profile_scopes = [{ profile_id: ACTOR, scope_id: SCOPE, active: true }];
  client.rows.mta_scopes = [{ id: SCOPE, code: "SYN", name: "Synthetic Scope", active: true }];
  client.rows.mta_detainees = [{
    id: DETAINEE, nid: "RDM-PTK-26-000001", code: "1", name: "Synthetic Detainee",
    nationality: "IDN", status: "ACTIVE", scope_id: SCOPE, entry_year: 2026,
    metadata: {}, created_at: "2026-12-01T00:00:00.000Z", updated_at: "2026-12-01T00:00:00.000Z",
  }];
  return { client, repositories: createMtaSupabaseReadRepositories({ client, actorId: ACTOR as never }) };
}

test("P9.6 Supabase read adapter returns only an active session profile", async () => {
  const { repositories } = fixture();
  const profile = await repositories.identity.getCurrentProfile();
  assert.equal(profile?.id, ACTOR);
  assert.equal(profile?.role, "EDITOR");
  assert.equal(profile?.active, true);
  const memberships = await repositories.identity.listActiveMemberships();
  assert.deepEqual(memberships, [{ scopeId: SCOPE, active: true }]);
});

test("P9.6 inactive profile cannot enumerate memberships", async () => {
  const { client, repositories } = fixture();
  client.rows.mta_profiles[0]!.active = false;
  assert.deepEqual(await repositories.identity.listActiveMemberships(), []);
  assert.equal(client.queries.some((q) => q.table === "mta_profile_scopes"), false);
});

test("P9.6 scoped detainee read verifies active membership and includes scope predicate", async () => {
  const { client, repositories } = fixture();
  const result = await repositories.detainees.getById(
    { actorId: ACTOR as never, scopeId: SCOPE as never },
    DETAINEE as never,
  );
  assert.equal(result?.id, DETAINEE);
  const detaineeQuery = client.queries.find((q) => q.table === "mta_detainees");
  assert.ok(detaineeQuery);
  assert.ok(detaineeQuery.filters.some(([kind, key, value]) => kind === "eq" && key === "scope_id" && value === SCOPE));
  assert.ok(client.queries.some((q) => q.table === "mta_profile_scopes" && q.filters.some(([kind, key, value]) => kind === "eq" && key === "profile_id" && value === ACTOR)));
});

test("P9.6 scoped detainee read fails closed when the scope is inactive", async () => {
  const { client, repositories } = fixture();
  client.rows.mta_scopes[0]!.active = false;
  const result = await repositories.detainees.getById(
    { actorId: ACTOR as never, scopeId: SCOPE as never },
    DETAINEE as never,
  );
  assert.equal(result, null);
  assert.equal(client.queries.some((q) => q.table === "mta_detainees"), false);
});

test("P9.6 scoped detainee read fails closed without active membership", async () => {
  const { client, repositories } = fixture();
  client.rows.mta_profile_scopes = [];
  const result = await repositories.detainees.getById(
    { actorId: ACTOR as never, scopeId: SCOPE as never },
    DETAINEE as never,
  );
  assert.equal(result, null);
  assert.equal(client.queries.some((q) => q.table === "mta_detainees"), false);
});

test("P9.6 detainee list distinguishes denied scope from a legitimate empty page", async () => {
  const { client, repositories } = fixture();
  client.rows.mta_profile_scopes = [];
  await assert.rejects(
    () => repositories.detainees.listPage({
      context: { actorId: ACTOR as never, scopeId: SCOPE as never },
      pageSize: 20,
    }),
    /MTA_READ_SCOPE_ACCESS_DENIED/,
  );
  assert.equal(client.queries.some((q) => q.table === "mta_detainees"), false);
});

test("P9.6 authorized scope with no detainees returns a legitimate empty page", async () => {
  const { client, repositories } = fixture();
  client.rows.mta_detainees = [];
  const page = await repositories.detainees.listPage({
    context: { actorId: ACTOR as never, scopeId: SCOPE as never },
    pageSize: 20,
  });
  assert.deepEqual(page, { items: [], nextCursor: null, hasMore: false });
});

test("P9.6 detainee list uses bounded stable keyset pagination", async () => {
  const { client, repositories } = fixture();
  const page = await repositories.detainees.listPage({
    context: { actorId: ACTOR as never, scopeId: SCOPE as never },
    pageSize: 50,
  });
  assert.equal(page.items.length, 1);
  assert.equal(page.hasMore, false);
  const query = client.queries.find((q) => q.table === "mta_detainees");
  assert.deepEqual(query?.orders, [["created_at", true], ["id", true]]);
  assert.equal(query?.limit, 51);
  assert.ok(query?.filters.some(([kind, key, value]) => kind === "eq" && key === "scope_id" && value === SCOPE));
});

test("P9.6 PostgreSQL microsecond timestamp cursors with offsets are accepted", async () => {
  const { client, repositories } = fixture();
  await repositories.detainees.listPage({
    context: { actorId: ACTOR as never, scopeId: SCOPE as never },
    pageSize: 20,
    after: { createdAt: "2026-12-01T00:00:00.123456+00:00", id: DETAINEE },
  });
  const query = client.queries.find((q) => q.table === "mta_detainees");
  assert.ok(query?.filters.some(([kind, key, value]) =>
    kind === "or" && key === "expression" && String(value).includes("2026-12-01T00:00:00.123456+00:00")));
});

test("P9.6 invalid cursor is rejected before query execution", async () => {
  const { client, repositories } = fixture();
  await assert.rejects(() => repositories.detainees.listPage({
    context: { actorId: ACTOR as never, scopeId: SCOPE as never },
    pageSize: 20,
    after: { createdAt: "2026-12-01 00:00:00", id: DETAINEE },
  }), /DETAINEE_CURSOR_INVALID/);
  assert.equal(client.queries.length, 0);
});

test("P9.6 adapter binds every scoped read to the verified actor", async () => {
  const { client, repositories } = fixture();
  await assert.rejects(() => repositories.detainees.listPage({
    context: { actorId: "44444444-4444-4444-8444-444444444444" as never, scopeId: SCOPE as never }, pageSize: 20,
  }), /MTA_READ_ACTOR_CONTEXT_MISMATCH/);
  assert.equal(client.queries.length, 0);
});

test("P9.6 invalid actor and scope identifiers are rejected", async () => {
  const { client, repositories } = fixture();
  const invalid = new FakeSupabase();
  assert.throws(() => createMtaSupabaseReadRepositories({ client: invalid, actorId: "not-a-uuid" as never }), /MTA_ACTOR_ID_INVALID/);
  await assert.rejects(() => repositories.detainees.listPage({
    context: { actorId: ACTOR as never, scopeId: "invalid" as never }, pageSize: 20,
  }), /MTA_SCOPE_ID_INVALID/);
  assert.equal(client.queries.length, 0);
});
