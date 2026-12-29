-- Q01: target and session posture (PostgreSQL 17; SELECT only)
SELECT
  current_database() AS database_name,
  current_user AS current_role,
  session_user AS session_role,
  current_schema() AS current_schema,
  current_setting('server_version') AS server_version,
  current_setting('transaction_read_only') AS transaction_read_only,
  inet_server_addr()::text AS server_address,
  inet_server_port() AS server_port,
  r.rolsuper,
  r.rolbypassrls,
  r.rolcreaterole,
  r.rolcreatedb,
  r.rolreplication,
  r.rolinherit
FROM pg_catalog.pg_roles AS r
WHERE r.rolname = current_user;
