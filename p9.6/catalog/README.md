# P9.6.35/P9.6.36 — Read-Only Catalog Query Starter

Status: source implementation only; not executed against PostgreSQL.

## Query files
- Q01 `q01-target-session.sql`: target/session posture.
- Q02 `q02-routine-inventory.sql`: routine identity and security metadata.
- Q03 `q03-routine-acl.sql`: explicit ACL or built-in default ACL baseline.
- Q04 `q04-schema-acl.sql`: schema ownership and ACL.
- Q05 `q05-role-membership.sql`: direct role membership and role attributes.
- Q06 `q06-relation-rls.sql`: relation ownership and RLS posture.
- Q07 `q07-policy-inventory.sql`: policy command, role, USING and WITH CHECK metadata.
- Q08 `q08-trigger-bindings.sql`: trigger state and trigger-function identity/security metadata.

## Static source guard
`test/p9.6-catalog-static-safety.test.mjs`:
- requires Q01–Q08;
- requires one SELECT statement per query file;
- strips line comments and nested block comments;
- strips single-quoted and double-quoted text;
- rejects dollar-quoted bodies, psql meta-commands, known mutation/admin/procedural keywords and backslash commands;
- requires exactly one terminal semicolon;
- includes lexical bypass-shape assertions.

This is a conservative lexical guard, not a PostgreSQL parser or proof of semantic read-only behavior. It does not establish that a SELECT cannot invoke a side-effecting function. Current query files are manually constrained to catalog expressions and built-in metadata functions; manual review, privilege restriction and read-only transaction remain mandatory.

## Compatibility and evidence limits
- Target version: PostgreSQL 17.
- Query scope currently names `public`, `private` and `mta_internal`; verify schemas against exact target before execution.
- Q03 does not fully resolve per-creator/per-schema `pg_default_acl` overlays or transitive role membership; Q11/Q13 remain necessary.
- Q05 reports direct memberships; transitive effective access requires a separate graph closure/effective privilege analysis.
- Q06 reports relation RLS flags and inheritance parent; it does not prove policy semantics.
- Q07 is policy catalog evidence, not runtime enforcement proof.
- Q08 lists internal and user triggers; expected trigger set must be reconciled with reviewed source.
- Missing catalog rows may reflect visibility limits.

## Execution boundary
No DB connection, SQL execution, workflow dispatch, migration replay, production access/write or deployment is authorized by these files. Existing `.github/workflows/p9.6-local-reconciliation.yml` remains a mutating Lane T workflow, not a Lane C catalog runner.
