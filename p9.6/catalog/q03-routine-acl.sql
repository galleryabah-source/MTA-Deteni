-- Q03: explicit ACL or built-in default ACL baseline (PostgreSQL 17; SELECT only)
-- Note: per-creator/per-schema pg_default_acl overlays and membership are separate checks.
SELECT
  n.nspname AS schema_name,
  p.proname AS routine_name,
  pg_catalog.pg_get_function_identity_arguments(p.oid) AS identity_arguments,
  owner_role.rolname AS owner_name,
  CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE grantee_role.rolname END AS grantee_name,
  acl.privilege_type,
  acl.is_grantable,
  CASE WHEN p.proacl IS NULL THEN 'builtin_default_acl' ELSE 'explicit_acl' END AS acl_source
FROM pg_catalog.pg_proc AS p
JOIN pg_catalog.pg_namespace AS n ON n.oid = p.pronamespace
JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = p.proowner
CROSS JOIN LATERAL pg_catalog.aclexplode(
  COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))
) AS acl
LEFT JOIN pg_catalog.pg_roles AS grantee_role ON grantee_role.oid = acl.grantee
WHERE n.nspname IN ('public', 'private', 'mta_internal')
ORDER BY n.nspname, p.proname, identity_arguments, grantee_name, acl.privilege_type;
