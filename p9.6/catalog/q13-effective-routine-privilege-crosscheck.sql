-- Q13: direct routine EXECUTE and schema USAGE cross-check for named API roles (PostgreSQL 17; SELECT only)
-- This is not a full transitive membership evaluator; compare with Q05 and role-specific has_*_privilege results.
WITH candidate_roles(role_name) AS (
  VALUES ('anon'), ('authenticated'), ('service_role'), ('PUBLIC')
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
  CASE WHEN candidate.role_name = 'PUBLIC'
       THEN EXISTS (
         SELECT 1 FROM pg_catalog.aclexplode(COALESCE(routine.proacl, pg_catalog.acldefault('f', routine.proowner))) AS acl
         WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE'
       )
       ELSE pg_catalog.has_function_privilege(candidate.role_name, routine.oid, 'EXECUTE')
  END AS has_execute,
  CASE WHEN candidate.role_name = 'PUBLIC' THEN NULL
       ELSE pg_catalog.has_schema_privilege(candidate.role_name, routine.nspname, 'USAGE')
  END AS has_schema_usage
FROM routines AS routine
CROSS JOIN candidate_roles AS candidate
ORDER BY routine.nspname, routine.proname, routine.identity_arguments, candidate.role_name;
