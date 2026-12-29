-- Q04: schema owner and ACL (PostgreSQL 17; SELECT only)
SELECT
  n.nspname AS schema_name,
  owner_role.rolname AS owner_name,
  CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE grantee_role.rolname END AS grantee_name,
  acl.privilege_type,
  acl.is_grantable,
  n.nspacl
FROM pg_catalog.pg_namespace AS n
JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = n.nspowner
LEFT JOIN LATERAL pg_catalog.aclexplode(n.nspacl) AS acl ON TRUE
LEFT JOIN pg_catalog.pg_roles AS grantee_role ON grantee_role.oid = acl.grantee
WHERE n.nspname IN ('public', 'private', 'mta_internal')
ORDER BY n.nspname, grantee_name, acl.privilege_type;
