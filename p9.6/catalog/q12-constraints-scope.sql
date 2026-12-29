-- Q12: constraint inventory and scope-related foreign keys (PostgreSQL 17; SELECT only)
SELECT
  source_ns.nspname AS source_schema,
  source_table.relname AS source_relation,
  constraint_row.conname AS constraint_name,
  constraint_row.contype AS constraint_type,
  constraint_row.convalidated AS is_validated,
  constraint_row.condeferrable AS is_deferrable,
  constraint_row.condeferred AS initially_deferred,
  target_ns.nspname AS referenced_schema,
  target_table.relname AS referenced_relation,
  pg_catalog.pg_get_constraintdef(constraint_row.oid, TRUE) AS definition
FROM pg_catalog.pg_constraint AS constraint_row
JOIN pg_catalog.pg_class AS source_table ON source_table.oid = constraint_row.conrelid
JOIN pg_catalog.pg_namespace AS source_ns ON source_ns.oid = source_table.relnamespace
LEFT JOIN pg_catalog.pg_class AS target_table ON target_table.oid = constraint_row.confrelid
LEFT JOIN pg_catalog.pg_namespace AS target_ns ON target_ns.oid = target_table.relnamespace
WHERE source_ns.nspname IN ('public', 'private', 'mta_internal')
ORDER BY source_ns.nspname, source_table.relname, constraint_row.conname;
