import {
  assertDetaineePageSize,
  assertScopedReadContext,
  MTA_READ_REPOSITORY_LIMITS,
  type DetaineeReadRepository,
  type IdentityReadRepository,
  type MtaActorId,
  type MtaDetaineeId,
  type MtaDetaineeReadModel,
  type MtaProfileReadModel,
  type MtaRole,
  type MtaScopeId,
  type MtaScopeMembershipReadModel,
  type MtaScopeReadModel,
  type ReadPage,
  type ScopeReadRepository,
  type StablePageCursor,
} from "../../application/ports/mta-read-repositories.ts";

type SupabaseResult = Readonly<{ data: unknown; error: unknown }>;
type SupabaseQuery = PromiseLike<SupabaseResult> & Readonly<{
  select(columns: string): SupabaseQuery;
  eq(column: string, value: string | boolean): SupabaseQuery;
  gt(column: string, value: string): SupabaseQuery;
  or(filters: string): SupabaseQuery;
  order(column: string, options: Readonly<{ ascending: boolean }>): SupabaseQuery;
  limit(count: number): SupabaseQuery;
  maybeSingle(): PromiseLike<SupabaseResult>;
}>;

/** Structural subset of Supabase JS. Supply only a server-created, request-scoped client. */
export type MtaSupabaseReadClient = Readonly<{
  from(table: string): SupabaseQuery;
}>;

const PROFILE_COLUMNS = "id,role,display_name,active,must_change_password,password_changed_at,password_reset_at";
const MEMBERSHIP_COLUMNS = "scope_id,active";
const SCOPE_COLUMNS = "id,code,name,active";
const DETAINEE_COLUMNS = "id,nid,code,name,nationality,status,scope_id,entry_year,metadata,created_at,updated_at";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIMESTAMP_CURSOR_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("MTA_READ_ROW_INVALID");
  return value as Record<string, unknown>;
}
function requiredString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim()) throw new Error("MTA_READ_ROW_INVALID");
  return value;
}
function nullableString(row: Record<string, unknown>, key: string): string | null {
  const value = row[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") throw new Error("MTA_READ_ROW_INVALID");
  return value;
}
function roleValue(value: unknown): MtaRole {
  const roles: readonly string[] = ["OWNER", "ADMIN", "EDITOR", "REVIEWER", "AUDITOR", "VIEWER", "HEALTHCARE"];
  if (typeof value !== "string" || !roles.includes(value)) throw new Error("MTA_READ_ROLE_INVALID");
  return value as MtaRole;
}
function metadataValue(value: unknown): Readonly<Record<string, unknown>> {
  if (value === null || value === undefined) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("MTA_READ_ROW_INVALID");
  return value as Readonly<Record<string, unknown>>;
}
function assertUuid(value: string, code: string): void {
  if (!UUID_PATTERN.test(value)) throw new Error(code);
}
function assertCursor(cursor: StablePageCursor): void {
  if (!TIMESTAMP_CURSOR_PATTERN.test(cursor.createdAt) || Number.isNaN(Date.parse(cursor.createdAt))) {
    throw new Error("DETAINEE_CURSOR_INVALID");
  }
  assertUuid(cursor.id, "DETAINEE_CURSOR_INVALID");
}
function throwQueryFailure(error: unknown): never {
  // Do not leak provider payloads, SQL, URLs, or credentials into API errors.
  void error;
  throw new Error("MTA_READ_REPOSITORY_QUERY_FAILED");
}
async function run(query: PromiseLike<SupabaseResult>): Promise<unknown> {
  const result = await query;
  if (result.error) throwQueryFailure(result.error);
  return result.data;
}
async function hasActiveActor(client: MtaSupabaseReadClient, actorId: MtaActorId): Promise<boolean> {
  assertUuid(actorId, "MTA_ACTOR_ID_INVALID");
  const data = await run(client.from("mta_profiles").select("id")
    .eq("id", actorId).eq("active", true).limit(1).maybeSingle());
  return data !== null && data !== undefined;
}

async function hasActiveMembership(client: MtaSupabaseReadClient, actorId: MtaActorId, scopeId: MtaScopeId): Promise<boolean> {
  assertUuid(actorId, "MTA_ACTOR_ID_INVALID");
  assertUuid(scopeId, "MTA_SCOPE_ID_INVALID");
  if (!(await hasActiveActor(client, actorId))) return false;
  const data = await run(client.from("mta_profile_scopes").select("scope_id")
    .eq("profile_id", actorId).eq("scope_id", scopeId).eq("active", true).limit(1).maybeSingle());
  return data !== null && data !== undefined;
}

async function hasActiveScopeAccess(client: MtaSupabaseReadClient, actorId: MtaActorId, scopeId: MtaScopeId): Promise<boolean> {
  if (!(await hasActiveMembership(client, actorId, scopeId))) return false;
  const scope = await run(client.from("mta_scopes").select("id")
    .eq("id", scopeId).eq("active", true).limit(1).maybeSingle());
  return scope !== null && scope !== undefined;
}
function mapProfile(value: unknown): MtaProfileReadModel {
  const row = record(value);
  if (typeof row.active !== "boolean" || typeof row.must_change_password !== "boolean") throw new Error("MTA_READ_ROW_INVALID");
  return {
    id: requiredString(row, "id") as MtaActorId,
    role: roleValue(row.role),
    displayName: nullableString(row, "display_name"),
    active: row.active,
    mustChangePassword: row.must_change_password,
    passwordChangedAt: nullableString(row, "password_changed_at"),
    passwordResetAt: nullableString(row, "password_reset_at"),
  };
}
function mapScope(value: unknown): MtaScopeReadModel {
  const row = record(value);
  if (typeof row.active !== "boolean") throw new Error("MTA_READ_ROW_INVALID");
  return { id: requiredString(row, "id") as MtaScopeId, code: requiredString(row, "code"), name: requiredString(row, "name"), active: row.active };
}
function mapDetainee(value: unknown): MtaDetaineeReadModel {
  const row = record(value);
  if (typeof row.entry_year !== "number") throw new Error("MTA_READ_ROW_INVALID");
  return {
    id: requiredString(row, "id") as MtaDetaineeId,
    nid: requiredString(row, "nid"),
    code: nullableString(row, "code"),
    name: requiredString(row, "name"),
    nationality: nullableString(row, "nationality"),
    status: requiredString(row, "status"),
    scopeId: requiredString(row, "scope_id") as MtaScopeId,
    entryYear: row.entry_year,
    metadata: metadataValue(row.metadata),
    createdAt: requiredString(row, "created_at"),
    updatedAt: requiredString(row, "updated_at"),
  };
}

export function createMtaSupabaseReadRepositories(options: Readonly<{ client: MtaSupabaseReadClient; actorId: MtaActorId }>): Readonly<{
  identity: IdentityReadRepository;
  scopes: ScopeReadRepository;
  detainees: DetaineeReadRepository;
}> {
  const { client, actorId } = options;
  assertUuid(actorId, "MTA_ACTOR_ID_INVALID");
  const assertBoundContext = (context: Readonly<{ actorId: MtaActorId; scopeId: MtaScopeId }>) => {
    assertScopedReadContext(context);
    if (context.actorId !== actorId) throw new Error("MTA_READ_ACTOR_CONTEXT_MISMATCH");
  };

  const identity: IdentityReadRepository = {
    getCurrentProfile: async () => {
      const data = await run(client.from("mta_profiles").select(PROFILE_COLUMNS)
        .eq("id", actorId).eq("active", true).limit(1).maybeSingle());
      return data == null ? null : mapProfile(data);
    },
    listActiveMemberships: async () => {
      if (!(await hasActiveActor(client, actorId))) return [];
      const data = await run(client.from("mta_profile_scopes").select(MEMBERSHIP_COLUMNS)
        .eq("profile_id", actorId).eq("active", true).limit(MTA_READ_REPOSITORY_LIMITS.maxPageSize + 1));
      if (!Array.isArray(data)) throw new Error("MTA_READ_ROW_INVALID");
      if (data.length > MTA_READ_REPOSITORY_LIMITS.maxPageSize) throw new Error("MTA_MEMBERSHIP_RESULT_LIMIT_EXCEEDED");
      return data.map((item): MtaScopeMembershipReadModel => {
        const row = record(item);
        if (row.active !== true) throw new Error("MTA_READ_ROW_INVALID");
        return { scopeId: requiredString(row, "scope_id") as MtaScopeId, active: true };
      });
    },
  };

  const scopes: ScopeReadRepository = {
    getActiveScope: async (context) => {
      assertBoundContext(context);
      if (!(await hasActiveMembership(client, actorId, context.scopeId))) return null;
      const data = await run(client.from("mta_scopes").select(SCOPE_COLUMNS)
        .eq("id", context.scopeId).eq("active", true).limit(1).maybeSingle());
      return data == null ? null : mapScope(data);
    },
  };

  const detainees: DetaineeReadRepository = {
    getById: async (context, detaineeId) => {
      assertBoundContext(context);
      assertUuid(detaineeId, "MTA_DETAINEE_ID_INVALID");
      if (!(await hasActiveScopeAccess(client, actorId, context.scopeId))) return null;
      const data = await run(client.from("mta_detainees").select(DETAINEE_COLUMNS)
        .eq("id", detaineeId).eq("scope_id", context.scopeId).limit(1).maybeSingle());
      return data == null ? null : mapDetainee(data);
    },
    listPage: async (query) => {
      assertBoundContext(query.context);
      assertDetaineePageSize(query.pageSize);
      if (query.after) assertCursor(query.after);
      if (!(await hasActiveScopeAccess(client, actorId, query.context.scopeId))) {
        // Do not conflate an authorization failure with a legitimate empty page.
        // The Edge route must map this stable code to 403 without exposing rows.
        throw new Error("MTA_READ_SCOPE_ACCESS_DENIED");
      }
      let request = client.from("mta_detainees").select(DETAINEE_COLUMNS)
        .eq("scope_id", query.context.scopeId)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true });
      if (query.after) {
        const cursor = query.after;
        request = request.or("created_at.gt." + cursor.createdAt + ",and(created_at.eq." + cursor.createdAt + ",id.gt." + cursor.id + ")");
      }
      const data = await run(request.limit(query.pageSize + 1));
      if (!Array.isArray(data)) throw new Error("MTA_READ_ROW_INVALID");
      const hasMore = data.length > query.pageSize;
      const page = data.slice(0, query.pageSize).map(mapDetainee);
      const last = page.at(-1);
      return {
        items: page,
        nextCursor: hasMore && last ? { createdAt: last.createdAt, id: last.id } : null,
        hasMore,
      };
    },
  };

  return Object.freeze({ identity, scopes, detainees });
}
