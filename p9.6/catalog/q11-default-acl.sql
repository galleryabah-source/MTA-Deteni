-- Q11: default ACL inventory (PostgreSQL 17; SELECT only)
SELECT
  creator_role.rolname AS creator_role,
  COALESCE(schema_ns.nspname, '<global>') AS schema_name,
  default_acl.defaclobjtype AS object_type,
  CASE WHEN acl.grantee = 0 THEN 'PUBLIC' ELSE grantee_role.rolname END AS grantee_name,
  acl.privilege_type,
  acl.is_grantable
FROM pg_catalog.pg_default_acl AS default_acl
JOIN pg_catalog.pg_roles AS creator_role ON creator_role.oid = default_acl.defaclrole
LEFT JOIN pg_catalog.pg_namespace AS schema_ns ON schema_ns.oid = default_acl.defaclnamespace
CROSS JOIN LATERAL pg_catalog.aclexplode(default_acl.defaclacl) AS acl
LEFT JOIN pg_catalog.pg_roles AS grantee_role ON grantee_role.oid = acl.grantee
ORDER BY creator_role.rolname, schema_name, default_acl.defaclobjtype, grantee_name, acl.privilege_type;
