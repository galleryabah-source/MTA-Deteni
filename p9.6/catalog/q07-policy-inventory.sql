-- Q07: RLS policy inventory (PostgreSQL 17; SELECT only)
SELECT
  n.nspname AS schema_name,
  c.relname AS relation_name,
  policy.polname AS policy_name,
  CASE policy.polcmd
    WHEN 'r' THEN 'SELECT'
    WHEN 'a' THEN 'INSERT'
    WHEN 'w' THEN 'UPDATE'
    WHEN 'd' THEN 'DELETE'
    WHEN '*' THEN 'ALL'
    ELSE policy.polcmd::text
  END AS command_name,
  policy.polpermissive AS is_permissive,
  ARRAY(
    SELECT CASE WHEN policy_role.role_oid = 0 THEN 'PUBLIC' ELSE role_info.rolname END
    FROM unnest(policy.polroles) AS policy_role(role_oid)
    LEFT JOIN pg_catalog.pg_roles AS role_info ON role_info.oid = policy_role.role_oid
    ORDER BY 1
  ) AS roles,
  pg_catalog.pg_get_expr(policy.polqual, policy.polrelid) AS using_expression,
  pg_catalog.pg_get_expr(policy.polwithcheck, policy.polrelid) AS with_check_expression
FROM pg_catalog.pg_policy AS policy
JOIN pg_catalog.pg_class AS c ON c.oid = policy.polrelid
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname IN ('public', 'private', 'mta_internal')
ORDER BY n.nspname, c.relname, policy.polname;
