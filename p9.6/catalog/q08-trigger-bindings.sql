-- Q08: trigger bindings, decoded event metadata and function security (PostgreSQL 17; SELECT only)
SELECT
  n.nspname AS schema_name,
  c.relname AS relation_name,
  trigger.tgname AS trigger_name,
  CASE trigger.tgenabled
    WHEN 'O' THEN 'origin_or_local'
    WHEN 'D' THEN 'disabled'
    WHEN 'R' THEN 'replica'
    WHEN 'A' THEN 'always'
    ELSE 'unknown'
  END AS enabled_state,
  trigger.tgisinternal AS is_internal,
  trigger.tgtype AS trigger_type_bits,
  (trigger.tgtype & 1) = 1 AS fires_per_row,
  CASE
    WHEN (trigger.tgtype & 64) = 64 THEN 'INSTEAD OF'
    WHEN (trigger.tgtype & 2) = 2 THEN 'BEFORE'
    ELSE 'AFTER'
  END AS trigger_timing,
  ARRAY_REMOVE(ARRAY[
    CASE WHEN (trigger.tgtype & 4) = 4 THEN 'INSERT' END,
    CASE WHEN (trigger.tgtype & 8) = 8 THEN 'DELETE' END,
    CASE WHEN (trigger.tgtype & 16) = 16 THEN 'UPDATE' END,
    CASE WHEN (trigger.tgtype & 32) = 32 THEN 'TRUNCATE' END
  ], NULL) AS trigger_events,
  trigger.tgdeferrable AS is_deferrable,
  trigger.tginitdeferred AS initially_deferred,
  trigger.tgconstraint AS constraint_oid,
  trigger.tgnargs AS argument_count,
  function_ns.nspname AS function_schema,
  function_proc.proname AS function_name,
  pg_catalog.pg_get_function_identity_arguments(function_proc.oid) AS identity_arguments,
  function_proc.prosecdef AS security_definer,
  function_owner.rolname AS function_owner
FROM pg_catalog.pg_trigger AS trigger
JOIN pg_catalog.pg_class AS c ON c.oid = trigger.tgrelid
JOIN pg_catalog.pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_catalog.pg_proc AS function_proc ON function_proc.oid = trigger.tgfoid
JOIN pg_catalog.pg_namespace AS function_ns ON function_ns.oid = function_proc.pronamespace
JOIN pg_catalog.pg_roles AS function_owner ON function_owner.oid = function_proc.proowner
WHERE n.nspname IN ('public', 'private', 'mta_internal')
ORDER BY n.nspname, c.relname, trigger.tgname;
