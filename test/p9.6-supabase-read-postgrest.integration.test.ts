import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  createMtaSupabaseReadRepositories,
  type MtaSupabaseReadClient,
} from "../src/infrastructure/supabase/mta-supabase-read-repositories.js";

const BASE_URL = process.env.P9_6_POSTGREST_URL ?? "http://127.0.0.1:3000";
const JWT_SECRET = process.env.P9_6_POSTGREST_JWT_SECRET ?? "";
const integrationEnabled = BASE_URL.startsWith("http://127.0.0.1:") && JWT_SECRET.length >= 32;
const ACTOR_A = "11111111-1111-4111-8111-111111111111";
const ACTOR_B = "44444444-4444-4444-8444-444444444444";
const ACTOR_INACTIVE = "99999999-9999-4999-8999-999999999999";
const SCOPE_A = "22222222-2222-4222-8222-222222222222";
const SCOPE_B = "55555555-5555-4555-8555-555555555555";
const SCOPE_INACTIVE = "77777777-7777-4777-8777-777777777777";
const SCOPE_C = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const DETAIN_A1 = "33333333-3333-4333-8333-333333333333";
const DETAIN_A2 = "33333333-3333-4333-8333-333333333334";
const DETAIN_B1 = "66666666-6666-4666-8666-666666666666";

type QueryResult = { data: unknown; error: unknown };
type Query = PromiseLike<QueryResult> & {
  select(columns: string): Query;
  eq(column: string, value: string | boolean): Query;
  gt(column: string, value: string): Query;
  or(filters: string): Query;
  order(column: string, options: { ascending: boolean }): Query;
  limit(count: number): Query;
  maybeSingle(): PromiseLike<QueryResult>;
};

function base64url(value: string): string {
  return Buffer.from(value).toString("base64url");
}
function issueJwt(actorId: string): string {
  const header = base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64url(JSON.stringify({
    role: "authenticated",
    sub: actorId,
    aud: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 300,
  }));
  const unsigned = header + "." + payload;
  const signature = createHmac("sha256", JWT_SECRET).update(unsigned).digest("base64url");
  return unsigned + "." + signature;
}

class PostgrestQuery implements Query {
  private readonly params = new URLSearchParams();
  private selected = false;
  constructor(private readonly client: PostgrestReadClient, private readonly table: string) {}
  select(columns: string): Query { this.params.set("select", columns); this.selected = true; return this; }
  eq(column: string, value: string | boolean): Query { this.params.append(column, "eq." + String(value)); return this; }
  gt(column: string, value: string): Query { this.params.append(column, "gt." + value); return this; }
  or(filters: string): Query { this.params.append("or", "(" + filters + ")"); return this; }
  order(column: string, options: { ascending: boolean }): Query {
    const prior = this.params.get("order");
    const item = column + "." + (options.ascending ? "asc" : "desc");
    this.params.set("order", prior ? prior + "," + item : item);
    return this;
  }
  limit(count: number): Query { this.params.set("limit", String(count)); return this; }
  private async execute(): Promise<QueryResult> {
    if (!this.selected) throw new Error("P9_6_TEST_SELECT_REQUIRED");
    const response = await fetch(BASE_URL + "/" + this.table + "?" + this.params.toString(), {
      method: "GET",
      headers: this.client.headers,
    });
    const text = await response.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!response.ok) return { data: null, error: { status: response.status, body: data } };
    return { data, error: null };
  }
  async maybeSingle(): Promise<QueryResult> {
    const result = await this.execute();
    if (result.error) return result;
    if (!Array.isArray(result.data)) return { data: null, error: { code: "P9_6_EXPECTED_ARRAY" } };
    return { data: result.data[0] ?? null, error: null };
  }
  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

class PostgrestReadClient implements MtaSupabaseReadClient {
  readonly headers: Headers;
  constructor(actorId: string) {
    this.headers = new Headers({
      Accept: "application/json",
      "Accept-Profile": "p9_6_it",
      Authorization: "Bearer " + issueJwt(actorId),
    });
  }
  from(table: string): Query { return new PostgrestQuery(this, table); }
}

function repositories(actorId: string) {
  return createMtaSupabaseReadRepositories({
    client: new PostgrestReadClient(actorId),
    actorId: actorId as never,
  });
}

test("P9.6.6 PostgREST integration is configured for disposable CI only", { skip: !integrationEnabled }, () => {
  assert.ok(JWT_SECRET.length >= 32, "P9_6_POSTGREST_JWT_SECRET must be at least 32 characters");
  assert.ok(BASE_URL.startsWith("http://127.0.0.1:"), "PostgREST integration URL must be loopback");
});

test("P9.6.6 actor A reads only its own active profile and membership", { skip: !integrationEnabled }, async () => {
  const repo = repositories(ACTOR_A);
  const profile = await repo.identity.getCurrentProfile();
  assert.equal((profile as { id: string } | null)?.id, ACTOR_A);
  const memberships = await repo.identity.listActiveMemberships();
  assert.deepEqual(memberships.map((x) => x.scopeId).sort(), [SCOPE_A, SCOPE_INACTIVE].sort());
});

test("P9.6.6 inactive actor cannot read profile, memberships, or detainees through direct PostgREST", { skip: !integrationEnabled }, async () => {
  const inactive = repositories(ACTOR_INACTIVE);
  assert.equal(await inactive.identity.getCurrentProfile(), null);
  assert.deepEqual(await inactive.identity.listActiveMemberships(), []);
  const direct = new PostgrestReadClient(ACTOR_INACTIVE);
  const memberships = await direct.from("mta_profile_scopes").select("scope_id");
  assert.deepEqual(memberships.data, [], "database RLS must suppress memberships for an inactive profile");
  const detainees = await direct.from("mta_detainees").select("id,nid,scope_id")
    .eq("scope_id", SCOPE_C);
  assert.deepEqual(detainees.data, [], "database RLS must suppress detainees even when an inactive actor has an active membership and scope");
});

test("P9.6.6 scope repository returns only active scopes in the actor membership set", { skip: !integrationEnabled }, async () => {
  const repoA = repositories(ACTOR_A);
  const ownScope = await repoA.scopes.getActiveScope({ actorId: ACTOR_A as never, scopeId: SCOPE_A as never });
  assert.equal(ownScope?.id, SCOPE_A);
  const otherScope = await repoA.scopes.getActiveScope({ actorId: ACTOR_A as never, scopeId: SCOPE_B as never });
  assert.equal(otherScope, null);
  const inactiveScope = await repoA.scopes.getActiveScope({ actorId: ACTOR_A as never, scopeId: SCOPE_INACTIVE as never });
  assert.equal(inactiveScope, null);
});

test("P9.6.6 RLS and repository scope checks prevent actor A from reading actor B detainees", { skip: !integrationEnabled }, async () => {
  const repoA = repositories(ACTOR_A);
  const result = await repoA.detainees.getById(
    { actorId: ACTOR_A as never, scopeId: SCOPE_B as never },
    DETAIN_B1 as never,
  );
  assert.equal(result, null);

  const direct = new PostgrestReadClient(ACTOR_A);
  const raw = await direct.from("mta_detainees").select("id,nid,scope_id")
    .eq("scope_id", SCOPE_B);
  assert.deepEqual(raw.data, [], "database RLS must hide rows from another scope even without repository pre-check");
});

test("P9.6.6 active-scope reads return only the caller's rows", { skip: !integrationEnabled }, async () => {
  const repoA = repositories(ACTOR_A);
  const page = await repoA.detainees.listPage({
    context: { actorId: ACTOR_A as never, scopeId: SCOPE_A as never },
    pageSize: 10,
  });
  assert.deepEqual(page.items.map((x) => x.id).sort(), [DETAIN_A1, DETAIN_A2].sort());
  assert.ok(page.items.every((x) => x.scopeId === SCOPE_A));

  const repoB = repositories(ACTOR_B);
  const bPage = await repoB.detainees.listPage({
    context: { actorId: ACTOR_B as never, scopeId: SCOPE_B as never },
    pageSize: 10,
  });
  assert.deepEqual(bPage.items.map((x) => x.id), [DETAIN_B1]);
});

test("P9.6.6 keyset pagination remains stable when created_at values are equal", { skip: !integrationEnabled }, async () => {
  const repoA = repositories(ACTOR_A);
  const first = await repoA.detainees.listPage({
    context: { actorId: ACTOR_A as never, scopeId: SCOPE_A as never },
    pageSize: 1,
  });
  assert.equal(first.items.length, 1);
  assert.equal(first.hasMore, true);
  assert.ok(first.nextCursor);
  const second = await repoA.detainees.listPage({
    context: { actorId: ACTOR_A as never, scopeId: SCOPE_A as never },
    pageSize: 1,
    after: first.nextCursor,
  });
  assert.equal(second.items.length, 1);
  assert.equal(second.hasMore, false);
  assert.notEqual(first.items[0]?.id, second.items[0]?.id);
});

test("P9.6.6 inactive scope is denied rather than represented as an empty page", { skip: !integrationEnabled }, async () => {
  const repoA = repositories(ACTOR_A);
  await assert.rejects(
    () => repoA.detainees.listPage({
      context: { actorId: ACTOR_A as never, scopeId: SCOPE_INACTIVE as never },
      pageSize: 10,
    }),
    /MTA_READ_SCOPE_ACCESS_DENIED/,
  );
});
