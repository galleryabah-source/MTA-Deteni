import {
  assertDetaineePageSize,
  assertScopedReadContext,
  type DetaineeReadRepository,
  type ReadPage,
  type MtaDetaineeReadModel,
  type ScopedReadContext,
  type StablePageCursor,
} from "../ports/mta-read-repositories.ts";

export type DetaineePageRequest = Readonly<{
  pageSize?: number;
  after?: StablePageCursor | null;
}>;

/**
 * Application query boundary for a paginated detainee read.
 *
 * The caller must supply a context resolved by server-side authentication and
 * scope authorization. HTTP request bodies/query parameters must never be used
 * to construct actorId. Scope selection is deliberately explicit.
 */
export async function listDetaineesPage(input: Readonly<{
  repository: DetaineeReadRepository;
  context: ScopedReadContext;
  request?: DetaineePageRequest;
}>): Promise<ReadPage<MtaDetaineeReadModel>> {
  const { repository, context } = input;
  const request = input.request ?? {};
  assertScopedReadContext(context);
  const pageSize = request.pageSize ?? 50;
  assertDetaineePageSize(pageSize);

  if (request.after) {
    if (!request.after.createdAt.trim() || !request.after.id.trim()) {
      throw new Error("DETAINEE_CURSOR_INVALID");
    }
  }

  return repository.listPage({
    context,
    pageSize,
    after: request.after ?? null,
  });
}
