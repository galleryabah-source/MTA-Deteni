-- P9.6 backup/restore PostgreSQL integration proof.
-- Runs only against the disposable PostgreSQL service provisioned by CI.
-- The operation SQL is installed immediately before this test by the workflow.
\set ON_ERROR_STOP on
begin;

do $$
declare
  v_actor uuid := '00000000-0000-4000-8000-000000000901';
  v_backup_id text := 'P96-IMMUTABLE-AUDIT-RESTORE-TEST';
  v_event_id uuid;
  v_original_hash text;
  v_after_hash text;
  v_after_count bigint;
  v_restore_count bigint;
  v_error text;
begin
  if to_regprocedure('public.mta_restore_backup_transaction(text,text,jsonb,uuid,text,text)') is null then
    raise exception 'P96_RESTORE_FUNCTION_NOT_INSTALLED';
  end if;

  if not has_function_privilege(
    'service_role',
    'public.mta_restore_backup_transaction(text,text,jsonb,uuid,text,text)',
    'EXECUTE'
  ) then
    raise exception 'P96_RESTORE_SERVICE_ROLE_GRANT_MISSING';
  end if;

  if has_function_privilege(
    'anon',
    'public.mta_restore_backup_transaction(text,text,jsonb,uuid,text,text)',
    'EXECUTE'
  ) or has_function_privilege(
    'authenticated',
    'public.mta_restore_backup_transaction(text,text,jsonb,uuid,text,text)',
    'EXECUTE'
  ) then
    raise exception 'P96_RESTORE_CLIENT_EXECUTE_GRANT_PRESENT';
  end if;

  insert into public.mta_audit_events(
    action,resource_type,resource_id,result,actor_user_id,request_id,correlation_id,metadata
  ) values (
    'P96_RESTORE_TEST_SEED','TEST','P96-IMMUTABLE-AUDIT','SUCCESS',
    v_actor,'p96-restore-test-seed','p96-restore-test-correlation',
    jsonb_build_object('syntheticOnly',true)
  ) returning id,event_hash into v_event_id,v_original_hash;

  if v_event_id is null or v_original_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'P96_RESTORE_TEST_AUDIT_SEED_INVALID';
  end if;

  -- The current restore function deletes the immutable audit ledger. The
  -- BEFORE DELETE trigger must reject the operation and PostgreSQL must roll
  -- back all work performed by the function call.
  begin
    perform public.mta_restore_backup_transaction(
      v_backup_id,
      repeat('a',64),
      jsonb_build_object(
        'detainees','[]'::jsonb,
        'blocks','[]'::jsonb,
        'rooms','[]'::jsonb,
        'movements','[]'::jsonb,
        'placements','[]'::jsonb,
        'leaves','[]'::jsonb,
        'documents','[]'::jsonb,
        'audit','[]'::jsonb
      ),
      v_actor,
      'p96-restore-test-request',
      'p96-restore-test-correlation'
    );
    raise exception 'P96_RESTORE_IMMUTABLE_AUDIT_DELETE_NOT_REJECTED';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error not like '%AUDIT_IMMUTABLE_HISTORY%' then
      raise;
    end if;
  end;

  select count(*),max(event_hash)
    into v_after_count,v_after_hash
  from public.mta_audit_events
  where id=v_event_id;

  if v_after_count<>1 or v_after_hash is distinct from v_original_hash then
    raise exception 'P96_RESTORE_AUDIT_LEDGER_NOT_PRESERVED';
  end if;

  select count(*) into v_restore_count
  from public.mta_audit_events
  where action='BACKUP_RESTORE'
    and resource_type='BACKUP'
    and resource_id=v_backup_id;

  if v_restore_count<>0 then
    raise exception 'P96_RESTORE_AUDIT_EVENT_WRITTEN_DESPITE_ROLLBACK';
  end if;
end
$$;

rollback;

select 'P96_BACKUP_RESTORE_IMMUTABLE_AUDIT_POSTGRES_PASS' as result;
