-- Q05: role attributes and direct membership edges (PostgreSQL 17; SELECT only)
SELECT
  member_role.rolname AS member_role,
  granted_role.rolname AS granted_role,
  membership.admin_option,
  membership.inherit_option,
  membership.set_option,
  member_role.rolsuper AS member_is_superuser,
  member_role.rolbypassrls AS member_bypasses_rls,
  granted_role.rolsuper AS granted_role_is_superuser,
  granted_role.rolbypassrls AS granted_role_bypasses_rls
FROM pg_catalog.pg_auth_members AS membership
JOIN pg_catalog.pg_roles AS member_role ON member_role.oid = membership.member
JOIN pg_catalog.pg_roles AS granted_role ON granted_role.oid = membership.roleid
ORDER BY member_role.rolname, granted_role.rolname;
