-- P9.5 database-backed audit-chain integration test.
-- Run only after all repository migrations have been replayed into disposable PostgreSQL.
-- Synthetic events are intentionally retained in this ephemeral database. The test
-- burns sequence values to prove valid PostgreSQL sequence gaps do not break the chain.
do $p95$
declare
  v_first_id uuid;
  v_second_id uuid;
  v_epoch bigint;
  v_first_sequence bigint;
  v_second_sequence bigint;
  v_first_hash text;
  v_second_previous_hash text;
  v_result jsonb;
  v_message text;
begin
  -- Simulate values reserved by transactions that later roll back.
  perform nextval('public.mta_audit_sequence_seq'::regclass);
  insert into public.mta_audit_events(
    action,resource_type,resource_id,result,actor_user_id,
    request_id,correlation_id,occurred_at,metadata
  ) values (
    'P95_SYNTHETIC_CHAIN_FIRST','TEST','P95-SYNTHETIC-001','SUCCESS',null,
    'P95-REQ-001','P95-CORR-001',now()+interval '10 minutes',
    jsonb_build_object('syntheticOnly',true,'testId','P9.5-AUDIT-CHAIN')
  )
  returning id,audit_epoch,audit_sequence,event_hash
  into v_first_id,v_epoch,v_first_sequence,v_first_hash;

  -- Burn another sequence value to prove gaps between committed events are valid.
  perform nextval('public.mta_audit_sequence_seq'::regclass);

  -- Deliberately earlier event time: chain order must follow audit_sequence,
  -- not caller-supplied occurred_at or UUID ordering.
  insert into public.mta_audit_events(
    action,resource_type,resource_id,result,actor_user_id,
    request_id,correlation_id,occurred_at,metadata
  ) values (
    'P95_SYNTHETIC_CHAIN_SECOND','TEST','P95-SYNTHETIC-002','SUCCESS',null,
    'P95-REQ-002','P95-CORR-002',now()-interval '10 minutes',
    jsonb_build_object('syntheticOnly',true,'testId','P9.5-AUDIT-CHAIN')
  )
  returning id,audit_epoch,audit_sequence,previous_hash
  into v_second_id,v_epoch,v_second_sequence,v_second_previous_hash;

  if v_first_sequence is null or v_second_sequence<=v_first_sequence+1 then
    raise exception 'P95_AUDIT_SEQUENCE_GAP_FIXTURE_NOT_CREATED';
  end if;
  if v_second_previous_hash is distinct from v_first_hash then
    raise exception 'P95_AUDIT_HASH_LINK_INVALID';
  end if;

  v_result:=public.mta_verify_audit_integrity();
  if coalesce((v_result->>'ok')::boolean,false) is not true
     or v_result->>'status'<>'INTEGRITY_VERIFIED_WITH_HISTORICAL_EVIDENCE_BOUNDARY' then
    raise exception 'P95_AUDIT_VALID_CHAIN_REJECTED:%',v_result;
  end if;

  -- Database trigger must reject mutation and deletion of historical evidence.
  begin
    update public.mta_audit_events set result='ALTERED'
    where id=v_first_id;
    raise exception 'P95_EXPECTED_UPDATE_IMMUTABILITY_BLOCK_NOT_TRIGGERED';
  exception when others then
    get stacked diagnostics v_message = message_text;
    if v_message<>'AUDIT_IMMUTABLE_HISTORY' then raise; end if;
  end;

  begin
    delete from public.mta_audit_events where id=v_first_id;
    raise exception 'P95_EXPECTED_DELETE_IMMUTABILITY_BLOCK_NOT_TRIGGERED';
  exception when others then
    get stacked diagnostics v_message = message_text;
    if v_message<>'AUDIT_IMMUTABLE_HISTORY' then raise; end if;
  end;

  -- Simulate storage tampering only inside this disposable database. Restore the
  -- original row before leaving the test so the final chain remains valid.
  perform set_config('session_replication_role','replica',true);
  update public.mta_audit_events set result='TAMPERED'
  where id=v_second_id;
  v_result:=public.mta_verify_audit_integrity();
  if coalesce((v_result->>'ok')::boolean,true) is not false
     or v_result->>'status'<>'INTEGRITY_COMPROMISED' then
    raise exception 'P95_AUDIT_TAMPER_NOT_DETECTED:%',v_result;
  end if;

  -- An active-epoch event missing its sequence is not a legitimate gap.
  update public.mta_audit_events set result='SUCCESS',audit_sequence=null
  where id=v_second_id;
  v_result:=public.mta_verify_audit_integrity();
  if v_result->>'reason'<>'ACTIVE_EPOCH_SEQUENCE_MISSING' then
    raise exception 'P95_AUDIT_MISSING_ACTIVE_SEQUENCE_NOT_DETECTED:%',v_result;
  end if;

  update public.mta_audit_events set audit_sequence=v_second_sequence
  where id=v_second_id;
  perform set_config('session_replication_role','origin',true);

  v_result:=public.mta_verify_audit_integrity();
  if coalesce((v_result->>'ok')::boolean,false) is not true then
    raise exception 'P95_AUDIT_CHAIN_NOT_RESTORED:%',v_result;
  end if;

  raise notice 'P95_AUDIT_CHAIN_POSTGRES_INTEGRATION_PASS epoch=% sequence=%..%',v_epoch,v_first_sequence,v_second_sequence;
end
$p95$;

select 'P95_AUDIT_CHAIN_POSTGRES_INTEGRATION_PASS' as result;
