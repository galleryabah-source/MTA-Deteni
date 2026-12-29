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

-- Behavioral movement verification in a disposable PostgreSQL transaction.
-- All fixture rows are synthetic and rolled back at the end.
begin;
set local request.jwt.claims = '{"role":"service_role"}';

do $p11$
declare
  v_actor uuid := '00000000-0000-4000-8000-000000000211';
  v_scope uuid;
  v_block uuid;
  v_room uuid;
  v_detainee uuid;
  v_first jsonb;
  v_replay jsonb;
  v_error text;
  v_key text := 'p11-movement-behavior-'||txid_current();
  v_hash text := repeat('a',64);
  v_count integer;
begin
  insert into auth.users(id,email)
  values(v_actor,'movement.behavior.test@example.invalid')
  on conflict (id) do nothing;

  insert into public.mta_profiles(id,role,display_name,active)
  values(v_actor,'OWNER','Synthetic movement OWNER',true)
  on conflict (id) do update set role=excluded.role,active=true,display_name=excluded.display_name;

  insert into public.mta_scopes(code,name,active)
  values('NONPROD-MOVE-'||txid_current(),'Synthetic movement scope',true)
  returning id into v_scope;

  insert into public.mta_profile_scopes(profile_id,scope_id,active)
  values(v_actor,v_scope,true);

  insert into public.mta_blocks(code,name,scope_id,status)
  values('NONPROD-MOVE-B-'||txid_current(),'Synthetic movement block',v_scope,'ACTIVE')
  returning id into v_block;

  insert into public.mta_rooms(block_id,code,name,capacity,status,scope_id)
  values(v_block,'NONPROD-MOVE-R-'||txid_current(),'Synthetic movement room',5,'ACTIVE',v_scope)
  returning id into v_room;

  insert into public.mta_detainees(code,name,status,scope_id,entry_year)
  values('NONPROD-MOVE-D-'||txid_current(),'Synthetic movement detainee','AKTIF',v_scope,2026)
  returning id into v_detainee;

  -- First authorized execution commits exactly one movement, placement, audit, outbox and idempotency response.
  v_first := public.mta_execute_movement_transaction(
    v_key,v_hash,v_detainee,v_room,v_actor,
    'req-p11-move-first','corr-p11-move-first','TRANSFER','Synthetic integration test',now()
  );
  if coalesce((v_first->>'ok')::boolean,false) is not true
     or coalesce((v_first->>'replayed')::boolean,true) is not false then
    raise exception 'P11_BEHAVIOR_FIRST_EXECUTION_INVALID';
  end if;

  -- Authorized replay returns the same movement identity and creates no duplicate side effects.
  v_replay := public.mta_execute_movement_transaction(
    v_key,v_hash,v_detainee,v_room,v_actor,
    'req-p11-move-replay','corr-p11-move-replay','TRANSFER','Synthetic integration test',now()
  );
  if coalesce((v_replay->>'replayed')::boolean,false) is not true
     or v_replay->>'movementId' <> v_first->>'movementId' then
    raise exception 'P11_BEHAVIOR_AUTHORIZED_REPLAY_INVALID';
  end if;

  select count(*) into v_count from public.mta_movements
  where id=(v_first->>'movementId')::uuid and detainee_id=v_detainee;
  if v_count<>1 then raise exception 'P11_BEHAVIOR_MOVEMENT_DUPLICATED'; end if;
  select count(*) into v_count from public.mta_placements
  where movement_id=(v_first->>'movementId')::uuid and detainee_id=v_detainee and until is null;
  if v_count<>1 then raise exception 'P11_BEHAVIOR_PLACEMENT_DUPLICATED_OR_MISSING'; end if;
  select count(*) into v_count from mta_internal.outbox_events where idempotency_key=v_key;
  if v_count<>1 then raise exception 'P11_BEHAVIOR_OUTBOX_DUPLICATED_OR_MISSING'; end if;
  select count(*) into v_count from mta_internal.idempotency_keys
  where idempotency_key=v_key and response->>'movementId'=v_first->>'movementId';
  if v_count<>1 then raise exception 'P11_BEHAVIOR_IDEMPOTENCY_RESPONSE_MISSING'; end if;

  -- Membership revocation must deny replay before the stored response is disclosed.
  update public.mta_profile_scopes set active=false
  where profile_id=v_actor and scope_id=v_scope;
  begin
    perform public.mta_execute_movement_transaction(
      v_key,v_hash,v_detainee,v_room,v_actor,
      'req-p11-move-revoked-replay','corr-p11-move-revoked-replay','TRANSFER','Synthetic integration test',now()
    );
    raise exception 'P11_BEHAVIOR_REVOKED_MEMBERSHIP_REPLAY_NOT_REJECTED';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error not like '%P11_DETAINEE_SCOPE_DENIED%' then raise; end if;
  end;

  -- Restore membership only to isolate the request-hash conflict assertion.
  update public.mta_profile_scopes set active=true
  where profile_id=v_actor and scope_id=v_scope;
  begin
    perform public.mta_execute_movement_transaction(
      v_key,repeat('b',64),v_detainee,v_room,v_actor,
      'req-p11-move-conflict','corr-p11-move-conflict','TRANSFER','Changed request hash',now()
    );
    raise exception 'P11_BEHAVIOR_IDEMPOTENCY_CONFLICT_NOT_REJECTED';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error not like '%P11_IDEMPOTENCY_CONFLICT%' then raise; end if;
  end;

  -- OWNER without active membership is still denied on a fresh request.
  update public.mta_profile_scopes set active=false
  where profile_id=v_actor and scope_id=v_scope;
  begin
    perform public.mta_execute_movement_transaction(
      v_key||'-new',repeat('c',64),v_detainee,v_room,v_actor,
      'req-p11-move-no-membership','corr-p11-move-no-membership','TRANSFER','Synthetic denied request',now()
    );
    raise exception 'P11_BEHAVIOR_OWNER_WITHOUT_SCOPE_NOT_REJECTED';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error not like '%P11_DETAINEE_SCOPE_DENIED%' then raise; end if;
  end;
end;
$p11$;

rollback;

select 'P11_MOVEMENT_REPLAY_BEHAVIOR_INTEGRATION_PASS' as result;

