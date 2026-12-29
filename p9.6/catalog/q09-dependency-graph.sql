-- Q09: static object dependency graph (PostgreSQL 17; SELECT only)
SELECT
  COALESCE(dependent_ns.nspname, dependent_proc_ns.nspname) AS dependent_schema,
  dependent_class.relname AS dependent_relation,
  dependent_proc.proname AS dependent_routine,
  COALESCE(referenced_ns.nspname, referenced_proc_ns.nspname) AS referenced_schema,
  referenced_class.relname AS referenced_relation,
  referenced_proc.proname AS referenced_routine,
  dependency.deptype AS dependency_type,
  pg_catalog.pg_describe_object(dependency.classid, dependency.objid, dependency.objsubid) AS dependent_object,
  pg_catalog.pg_describe_object(dependency.refclassid, dependency.refobjid, dependency.refobjsubid) AS referenced_object
FROM pg_catalog.pg_depend AS dependency
LEFT JOIN pg_catalog.pg_class AS dependent_class
  ON dependency.classid = 'pg_catalog.pg_class'::pg_catalog.regclass AND dependent_class.oid = dependency.objid
LEFT JOIN pg_catalog.pg_namespace AS dependent_ns ON dependent_ns.oid = dependent_class.relnamespace
LEFT JOIN pg_catalog.pg_proc AS dependent_proc
  ON dependency.classid = 'pg_catalog.pg_proc'::pg_catalog.regclass AND dependent_proc.oid = dependency.objid
LEFT JOIN pg_catalog.pg_namespace AS dependent_proc_ns ON dependent_proc_ns.oid = dependent_proc.pronamespace
LEFT JOIN pg_catalog.pg_class AS referenced_class
  ON dependency.refclassid = 'pg_catalog.pg_class'::pg_catalog.regclass AND referenced_class.oid = dependency.refobjid
LEFT JOIN pg_catalog.pg_namespace AS referenced_ns ON referenced_ns.oid = referenced_class.relnamespace
LEFT JOIN pg_catalog.pg_proc AS referenced_proc
  ON dependency.refclassid = 'pg_catalog.pg_proc'::pg_catalog.regclass AND referenced_proc.oid = dependency.refobjid
LEFT JOIN pg_catalog.pg_namespace AS referenced_proc_ns ON referenced_proc_ns.oid = referenced_proc.pronamespace
WHERE (dependent_ns.nspname IN ('public', 'private', 'mta_internal')
    OR dependent_proc_ns.nspname IN ('public', 'private', 'mta_internal')
    OR referenced_ns.nspname IN ('public', 'private', 'mta_internal')
    OR referenced_proc_ns.nspname IN ('public', 'private', 'mta_internal'))
ORDER BY dependent_object, referenced_object, dependency.deptype;
