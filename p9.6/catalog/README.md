# P9.6.35–P9.6.37 — Read-Only Catalog Query Suite

Status: source implementation only; not executed against PostgreSQL.

## Query inventory
- Q01 `q01-target-session.sql`: target/session posture.
- Q02 `q02-routine-inventory.sql`: routine identity/security metadata.
- Q03 `q03-routine-acl.sql`: explicit ACL or built-in default ACL baseline.
- Q04 `q04-schema-acl.sql`: schema ownership and ACL.
- Q05 `q05-role-membership.sql`: role attributes and direct membership edges.
- Q06 `q06-relation-rls.sql`: relation ownership and RLS posture.
- Q07 `q07-policy-inventory.sql`: policy command, roles, USING and WITH CHECK.
- Q08 `q08-trigger-bindings.sql`: decoded trigger state, timing, row/statement level, event set, deferral and function binding.
- Q09 `q09-dependency-graph.sql`: static catalog dependency edges.
- Q10 `q10-extension-inventory.sql`: installed extension version/schema/owner.
- Q11 `q11-default-acl.sql`: creator/schema/object-type default ACL entries.
- Q12 `q12-constraints-scope.sql`: constraints and referenced relation definitions.
- Q13 `q13-effective-routine-privilege-crosscheck.sql`: named-role routine EXECUTE and schema USAGE cross-check.

## Static source guard
`test/p9.6-catalog-static-safety.test.mjs` requires exactly Q01–Q13 and one SELECT statement per file. It strips line/nested block comments and quoted text, rejects dollar-quoted bodies, psql meta-commands and common mutation/admin/procedural keywords, requires one terminal semicolon, and includes lexical bypass-shape assertions.

This is lexical source lint, not a PostgreSQL parser or semantic proof. It cannot establish that an arbitrary SELECT is side-effect-free. Manual review, role privilege restriction and a read-only transaction remain mandatory.

## Known limitations
- Target version is PostgreSQL 17; schema scope is `public`, `private`, `mta_internal`.
- Q03 uses explicit ACL or built-in default function ACL. Q11 separately lists per-creator/per-schema defaults; full effective privilege resolution still requires interpretation.
- Q05 lists direct role membership edges; Q13 checks named roles but does not compute a complete transitive role graph independently.
- Q06/Q07 are catalog posture only, not runtime RLS proof.
- Q09 covers static `pg_depend` edges; dynamic SQL dependencies are not proven.
- Q12 inventories constraints; semantic scope invariants still require an approved expected matrix.
- Q13 checks named API roles. PUBLIC is assessed through explicit/default ACL expansion and has no schema USAGE check; role membership and object ownership semantics require reviewer interpretation.
- Catalog visibility is permission-dependent; missing rows are not proof of absence.

## Execution boundary
No DB connection, SQL execution, workflow dispatch, migration replay, production access/write or deployment is authorized. The existing `.github/workflows/p9.6-local-reconciliation.yml` is a mutating Lane T workflow and is not a catalog-only runner.
