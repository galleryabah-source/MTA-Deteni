# P9.6.35 — Read-Only Catalog SQL Implementation & Static Safety Tests

Status: **source implementation only; not executed against PostgreSQL**.

## Scope
This slice adds a deliberately small, reviewable catalog query starter set and a static source guard. It does not implement all Q01–Q13, provision a database, connect to any database, replay migrations, or certify catalog state.

## Files
- `p9.6/catalog/README.md`: execution boundary and query inventory.
- `p9.6/catalog/q01-target-session.sql`: target/session posture.
- `p9.6/catalog/q02-routine-inventory.sql`: routine identity and security metadata.
- `p9.6/catalog/q03-routine-acl.sql`: explicit/default ACL baseline with caveats.
- `p9.6/catalog/q04-schema-acl.sql`: schema ownership and ACL.
- `test/p9.6-catalog-static-safety.test.mjs`: lexical static guard over the query files.

## Safety model
The static guard is a source lint, not a SQL parser or proof of semantic read-only behavior. It strips comments and quoted literals for keyword scanning, requires SELECT/WITH as the first token, rejects known mutation/administrative keywords, rejects psql meta-commands, and checks statement terminators. Manual review and database-role enforcement remain mandatory.

## PostgreSQL compatibility
The initial query set targets PostgreSQL 17, matching the disposable service image in the existing P9.6 workflow. Q01 uses catalog fields available in PostgreSQL 17. Do not run it against another major version without compatibility review.

## Important caveats
- Q03 expands explicit function ACL or PostgreSQL's built-in default ACL when proacl is NULL. It does not fully calculate per-creator/per-schema pg_default_acl overlays or transitive membership. Q11/Q13 are still required.
- Catalog visibility is permission-dependent. Missing rows cannot be interpreted as absence without a completeness check.
- Query results are Tier C only when run against an exact, independently verified disposable target and preserved with provenance.
- Existing `.github/workflows/p9.6-local-reconciliation.yml` is mutating and must not be used as a catalog-only runner.

## Execution status
Static source files created: yes.
Static test execution: not run.
Database connection/query execution: not run.
Migration replay/workflow dispatch: not run.
Production access/write/deployment: not performed.
