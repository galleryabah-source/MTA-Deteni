-- P9.6/P11 movement RPC ACL integration test.
-- Run only after repository migrations are replayed into disposable PostgreSQL.
do $$
declare
  v_internal regprocedure := to_regprocedure('mta_internal.execute_movement_transaction(text,text,uuid,uuid,uuid,text,text,text,text,timestamp with time zone)');
  v_public regprocedure := to_regprocedure('public.mta_execute_movement_transaction(text,text,uuid,uuid,uuid,text,text,text,text,timestamp with time zone)');
begin
  if v_internal is null then raise exception 'P11_ACL_INTERNAL_FUNCTION_MISSING'; end if;
  if v_public is null then raise exception 'P11_ACL_PUBLIC_WRAPPER_MISSING'; end if;

  if has_function_privilege('anon', v_internal, 'EXECUTE') then
    raise exception 'P11_ACL_ANON_CAN_EXECUTE_INTERNAL';
  end if;
  if has_function_privilege('authenticated', v_internal, 'EXECUTE') then
    raise exception 'P11_ACL_AUTHENTICATED_CAN_EXECUTE_INTERNAL';
  end if;
  if not has_function_privilege('service_role', v_internal, 'EXECUTE') then
    raise exception 'P11_ACL_SERVICE_ROLE_CANNOT_EXECUTE_INTERNAL';
  end if;

  if has_function_privilege('anon', v_public, 'EXECUTE') then
    raise exception 'P11_ACL_ANON_CAN_EXECUTE_WRAPPER';
  end if;
  if has_function_privilege('authenticated', v_public, 'EXECUTE') then
    raise exception 'P11_ACL_AUTHENTICATED_CAN_EXECUTE_WRAPPER';
  end if;
  if not has_function_privilege('service_role', v_public, 'EXECUTE') then
    raise exception 'P11_ACL_SERVICE_ROLE_CANNOT_EXECUTE_WRAPPER';
  end if;
end;
$$;

select 'P11_MOVEMENT_RPC_ACL_INTEGRATION_PASS' as result;
