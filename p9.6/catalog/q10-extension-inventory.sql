-- Q10: installed extension inventory and placement (PostgreSQL 17; SELECT only)
SELECT
  extension.extname AS extension_name,
  extension.extversion AS extension_version,
  schema_ns.nspname AS extension_schema,
  owner_role.rolname AS owner_name,
  extension.extrelocatable AS relocatable
FROM pg_catalog.pg_extension AS extension
JOIN pg_catalog.pg_namespace AS schema_ns ON schema_ns.oid = extension.extnamespace
JOIN pg_catalog.pg_roles AS owner_role ON owner_role.oid = extension.extowner
ORDER BY extension.extname;
