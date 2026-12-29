-- Q06: relation ownership and RLS posture (PostgreSQL 17; SELECT only)
SELECT
  n.nspname AS schema_name,
  c.relname AS relation_name,
  c.relkind,
  owner_role.rolname AS owner_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  c.relpersistence,
  parent_ns.nspname AS parent_schema,
  parent.relname AS parent_relation
FROM pg_catalog.pg_class AS c
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = c.relowner
LEFT JOIN pg_catalog.pg_inherits AS inheritance ON inheritance.inhrelid = c.oid
LEFT JOIN pg_catalog.pg_class AS parent ON parent.oid = inheritance.inhparent
LEFT JOIN pg_catalog.pg_namespace AS parent_ns ON parent_ns.oid = parent.relnamespace
WHERE n.nspname IN ('public', 'private', 'mta_internal')
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
ORDER BY n.nspname, c.relname, parent_ns.nspname, parent.relname;
