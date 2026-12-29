/**
 * P9.6 typed, intent-oriented read repository ports.
 *
 * These ports intentionally expose domain queries rather than SQL strings or
 * dynamic table names. They do not provide mutation methods. Implementations
 * must use the request-scoped Supabase client or a reviewed read adapter and
 * must enforce current actor + active scope membership before returning rows.
 */

export type MtaActorId = string & { readonly __brand: "MtaActorId" };
export type MtaScopeId = string & { readonly __brand: "MtaScopeId" };
export type MtaDetaineeId = string & { readonly __brand: "MtaDetaineeId" };

export type MtaRole =
  | "OWNER"
  | "ADMIN"
  | "EDITOR"
  | "REVIEWER"
  | "AUDITOR"
  | "VIEWER"
  | "HEALTHCARE";

export type ScopedReadContext = Readonly<{
  /** Resolved from the verified Supabase session; never copied from request body. */
  actorId: MtaActorId;
  /** Explicit active scope selected by trusted server-side authorization. */
  scopeId: MtaScopeId;
}>;

export type MtaProfileReadModel = Readonly<{
  id: MtaActorId;
  role: MtaRole;
  displayName: string | null;
  active: boolean;
  mustChangePassword: boolean;
  passwordChangedAt: string | null;
  passwordResetAt: string | null;
}>;

export type MtaScopeMembershipReadModel = Readonly<{
  scopeId: MtaScopeId;
  active: boolean;
}>;

export type MtaScopeReadModel = Readonly<{
  id: MtaScopeId;
  code: string;
  name: string;
  active: boolean;
}>;

export type MtaDetaineeReadModel = Readonly<{
  id: MtaDetaineeId;
  nid: string;
  code: string | null;
  name: string;
  nationality: string | null;
  status: string;
  scopeId: MtaScopeId;
  entryYear: number;
  metadata: Readonly<Record<string, unknown>>;
  createdAt: string;
  updatedAt: string;
}>;

export type StablePageCursor = Readonly<{
  createdAt: string;
  id: string;
}>;

export type ReadPage<T> = Readonly<{
  items: readonly T[];
  nextCursor: StablePageCursor | null;
  hasMore: boolean;
}>;

export type DetaineePageQuery = Readonly<{
  context: ScopedReadContext;
  pageSize: number;
  after?: StablePageCursor | null;
}>;

export interface IdentityReadRepository {
  /** Returns null for missing/inactive profiles; must not disclose auth secrets. */
  getActiveProfile(actorId: MtaActorId): Promise<MtaProfileReadModel | null>;
  /** Only active memberships are returned. */
  listActiveMemberships(actorId: MtaActorId): Promise<readonly MtaScopeMembershipReadModel[]>;
}

export interface ScopeReadRepository {
  /** Scope lookup must be bound to actor's current active membership. */
  getActiveScope(context: ScopedReadContext): Promise<MtaScopeReadModel | null>;
}

export interface DetaineeReadRepository {
  /** Cross-scope lookups must return null, not an unscoped row. */
  getById(context: ScopedReadContext, detaineeId: MtaDetaineeId): Promise<MtaDetaineeReadModel | null>;
  /** Stable, bounded keyset pagination; pageSize is limited by implementation. */
  listPage(query: DetaineePageQuery): Promise<ReadPage<MtaDetaineeReadModel>>;
}

export type MtaReadRepositories = Readonly<{
  identity: IdentityReadRepository;
  scopes: ScopeReadRepository;
  detainees: DetaineeReadRepository;
}>;

export const MTA_READ_REPOSITORY_LIMITS = Object.freeze({
  defaultPageSize: 50,
  maxPageSize: 200,
  ordering: "created_at,id" as const,
});

export function assertDetaineePageSize(pageSize: number): void {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > MTA_READ_REPOSITORY_LIMITS.maxPageSize) {
    throw new Error("DETAINEE_PAGE_SIZE_OUT_OF_RANGE");
  }
}

export function assertScopedReadContext(context: ScopedReadContext): void {
  if (!context.actorId.trim() || !context.scopeId.trim()) {
    throw new Error("SCOPED_READ_CONTEXT_REQUIRED");
  }
}
