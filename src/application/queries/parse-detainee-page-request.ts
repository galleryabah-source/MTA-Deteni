import {
  assertDetaineePageSize,
  type StablePageCursor,
} from "../ports/mta-read-repositories.ts";
import type { DetaineePageRequest } from "./list-detainees-page.ts";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/;

function single(params: URLSearchParams, key: string): string | null {
  const values = params.getAll(key);
  if (values.length > 1) throw new Error("DETAINEE_QUERY_PARAMETER_DUPLICATE");
  return values[0] ?? null;
}

/** Parse only pagination inputs. Actor and scope are deliberately not accepted here. */
export function parseDetaineePageRequest(params: URLSearchParams): DetaineePageRequest {
  const rawLimit = single(params, "limit");
  let pageSize = 50;
  if (rawLimit !== null) {
    if (!/^\d{1,3}$/.test(rawLimit)) throw new Error("DETAINEE_PAGE_SIZE_INVALID");
    pageSize = Number(rawLimit);
  }
  assertDetaineePageSize(pageSize);

  const createdAt = single(params, "afterCreatedAt");
  const id = single(params, "afterId");
  if ((createdAt === null) !== (id === null)) throw new Error("DETAINEE_CURSOR_INVALID");

  let after: StablePageCursor | null = null;
  if (createdAt !== null && id !== null) {
    if (!TIMESTAMP_PATTERN.test(createdAt) || Number.isNaN(Date.parse(createdAt)) || !UUID_PATTERN.test(id)) {
      throw new Error("DETAINEE_CURSOR_INVALID");
    }
    after = { createdAt, id };
  }
  return { pageSize, after };
}
