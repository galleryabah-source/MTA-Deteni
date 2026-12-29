-- Q13: routine EXECUTE and schema USAGE cross-check for named API roles (PostgreSQL 17; SELECT only)
WITH candidate_roles(role_name) AS (
  VALUES ('anon'), ('authenticated'), ('service_role')
), routines AS (
  SELECT p.oid, n.nspname, p.proname,
         pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
         p.proowner, p.proacl
  FROM pg_catalog.pg_proc AS p
  JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'private', 'mta_internal')
)
SELECT
  routine.nspname AS schema_name,
  routine.proname AS routine_name,
  routine.identity_arguments,
  candidate.role_name,
  (role_info.oid IS NOT NULL) AS role_exists,
  CASE WHEN role_info.oid IS NULL THEN NULL
       ELSE pg_catalog.has_function_privilege(role_info.oid, routine.oid, 'EXECUTE')
  END AS has_execute,
  CASE WHEN role_info.oid IS NULL THEN NULL
       ELSE pg_catalog.has_schema_privilege(role_info.oid, routine.nspname, 'USAGE')
  END AS has_schema_usage,
  EXISTS (
    SELECT 1
    FROM pg_catalog.aclexplode(COALESCE(routine.proacl, pg_catalog.acldefault('f', routine.proowner))) AS acl
    WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
  ) AS public_has_execute
FROM routines AS routine
CROSS JOIN candidate_roles AS candidate
LEFT JOIN pg_catalog.pg_roles AS role_info ON role_info.rolname = candidate.role_name
ORDER BY routine.nspname, routine.proname, routine.identity_arguments, candidate.role_name;
