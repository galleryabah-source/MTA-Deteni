import test from "node:test";
import assert from "node:assert/strict";
import { parseDetaineePageRequest } from "../src/application/queries/parse-detainee-page-request.ts";

test("P9.6.9-B defaults to bounded first page", () => {
  assert.deepEqual(parseDetaineePageRequest(new URLSearchParams()), { pageSize: 50, after: null });
});

test("P9.6.9-B parses explicit bounded limit and cursor", () => {
  const params = new URLSearchParams({
    limit: "25",
    afterCreatedAt: "2026-12-01T00:00:00.123456+00:00",
    afterId: "33333333-3333-4333-8333-333333333333",
  });
  assert.deepEqual(parseDetaineePageRequest(params), {
    pageSize: 25,
    after: { createdAt: "2026-12-01T00:00:00.123456+00:00", id: "33333333-3333-4333-8333-333333333333" },
  });
});

test("P9.6.9-B rejects duplicate pagination parameters", () => {
  const params = new URLSearchParams("limit=10&limit=20");
  assert.throws(() => parseDetaineePageRequest(params), /DETAINEE_QUERY_PARAMETER_DUPLICATE/);
});

test("P9.6.9-B rejects malformed and oversized page limits", () => {
  for (const limit of ["0", "201", "-1", "1.5", "abc", "1000"]) {
    assert.throws(() => parseDetaineePageRequest(new URLSearchParams({ limit })));
  }
});

test("P9.6.9-B rejects partial or malformed cursors", () => {
  assert.throws(() => parseDetaineePageRequest(new URLSearchParams({ afterId: "33333333-3333-4333-8333-333333333333" })), /DETAINEE_CURSOR_INVALID/);
  assert.throws(() => parseDetaineePageRequest(new URLSearchParams({
    afterCreatedAt: "2026-12-01 00:00:00",
    afterId: "33333333-3333-4333-8333-333333333333",
  })), /DETAINEE_CURSOR_INVALID/);
});

test("P9.6.9-B pagination parser never accepts actor or scope as trusted context", () => {
  const parsed = parseDetaineePageRequest(new URLSearchParams({
    actorId: "44444444-4444-4444-8444-444444444444",
    scopeId: "55555555-5555-4555-8555-555555555555",
  }));
  assert.deepEqual(parsed, { pageSize: 50, after: null });
  assert.equal("actorId" in parsed, false);
  assert.equal("scopeId" in parsed, false);
});
