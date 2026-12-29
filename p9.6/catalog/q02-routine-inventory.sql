-- Q02: routine inventory and security metadata (PostgreSQL 17; SELECT only)
SELECT
  n.nspname AS schema_name,
  p.proname AS routine_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
  pg_catalog.pg_get_function_result(p.oid) AS result_type,
  p.prokind,
  l.lanname AS language_name,
  p.provolatile,
  p.prosecdef AS security_definer,
  p.proleakproof AS leakproof,
  owner_role.rolname AS owner_name,
  p.proconfig,
  p.proacl
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
JOIN pg_catalog.pg_language AS l ON l.oid = p.prolang
JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = p.proowner
WHERE n.nspname IN ('public', 'private', 'mta_internal')
ORDER BY n.nspname, p.proname, pg_catalog.pg_get_function_identity_arguments(p.oid);
