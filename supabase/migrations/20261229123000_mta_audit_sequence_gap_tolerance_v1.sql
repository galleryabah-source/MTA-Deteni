-- P9.5 audit verifier correction: PostgreSQL sequences are non-transactional.
-- Gaps are valid after rollback or unused nextval reservations; integrity is proven
-- by strictly increasing sequence order plus an unbroken hash chain, not contiguity.
-- This migration is a draft feature-branch change and is executed only by disposable CI.
begin;

create or replace function public.mta_verify_audit_integrity()
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  r record;
  v_previous text;
  v_expected text;
  v_count bigint:=0;
  v_legacy_count bigint:=0;
  v_branch_count bigint:=0;
  v_epoch bigint;
  v_genesis text;
  v_previous_sequence bigint;
  v_unsequenced_active bigint:=0;
begin
  select epoch_id,genesis_hash into v_epoch,v_genesis
  from public.mta_audit_chain_epochs
  where status='ACTIVE'
  order by epoch_id desc limit 1;

  if v_epoch is null then
    return jsonb_build_object('ok',false,'status','INTEGRITY_COMPROMISED','reason','AUDIT_CHAIN_EPOCH_NOT_INITIALIZED');
  end if;

  select count(*) into v_unsequenced_active
  from public.mta_audit_events
  where audit_epoch=v_epoch and audit_sequence is null;

  if v_unsequenced_active>0 then
    return jsonb_build_object(
      'ok',false,'status','INTEGRITY_COMPROMISED',
      'reason','ACTIVE_EPOCH_SEQUENCE_MISSING',
      'unsequencedActiveEvents',v_unsequenced_active
    );
  end if;

  for r in
    select * from public.mta_audit_events
    where audit_sequence is null
    order by occurred_at asc,id asc
  loop
    v_legacy_count:=v_legacy_count+1;
    v_expected:=encode(extensions.digest(
      private.mta_audit_canonical_material(
        r.id,r.action,r.resource_type,r.resource_id,r.result,
        r.actor_user_id,r.request_id,r.correlation_id,r.occurred_at,
        coalesce(r.metadata,'{}'::jsonb),r.previous_hash
      ),'sha256'),'hex');
    if r.event_hash is distinct from v_expected then
      return jsonb_build_object('ok',false,'status','INTEGRITY_COMPROMISED','reason','HISTORICAL_EVENT_HASH_INVALID','eventId',r.id);
    end if;
  end loop;

  select count(*) into v_branch_count
  from (
    select previous_hash from public.mta_audit_events
    where audit_sequence is null and previous_hash is not null
    group by previous_hash having count(*)>1
  ) b;

  v_previous:=v_genesis;
  v_previous_sequence:=null;
  v_count:=0;

  for r in
    select * from public.mta_audit_events
    where audit_epoch=v_epoch and audit_sequence is not null
    order by audit_sequence asc
  loop
    v_count:=v_count+1;

    -- Sequence values are allocated outside transaction rollback semantics.
    -- A gap is therefore not tamper evidence. Reject only invalid/non-monotonic
    -- values; hash-link continuity is the authoritative append-integrity proof.
    if r.audit_sequence<=0
       or (v_previous_sequence is not null and r.audit_sequence<=v_previous_sequence) then
      return jsonb_build_object(
        'ok',false,'status','INTEGRITY_COMPROMISED',
        'reason','AUDIT_SEQUENCE_NOT_MONOTONIC',
        'auditSequence',r.audit_sequence,'eventId',r.id
      );
    end if;

    if r.previous_hash is distinct from v_previous then
      return jsonb_build_object('ok',false,'status','INTEGRITY_COMPROMISED','reason','AUDIT_HASH_LINK_INVALID','auditSequence',r.audit_sequence,'eventId',r.id);
    end if;

    v_expected:=encode(extensions.digest(
      private.mta_audit_canonical_material(
        r.id,r.action,r.resource_type,r.resource_id,r.result,
        r.actor_user_id,r.request_id,r.correlation_id,r.occurred_at,
        coalesce(r.metadata,'{}'::jsonb),v_previous
      ),'sha256'),'hex');

    if r.event_hash is distinct from v_expected then
      return jsonb_build_object('ok',false,'status','INTEGRITY_COMPROMISED','reason','AUDIT_HASH_INVALID','auditSequence',r.audit_sequence,'eventId',r.id);
    end if;

    v_previous:=r.event_hash;
    v_previous_sequence:=r.audit_sequence;
  end loop;

  return jsonb_build_object(
    'ok',true,
    'status','INTEGRITY_VERIFIED_WITH_HISTORICAL_EVIDENCE_BOUNDARY',
    'historicalEvents',v_legacy_count,
    'historicalBranchPoints',v_branch_count,
    'activeEpoch',v_epoch,
    'activeEpochEvents',v_count,
    'genesisHash',v_genesis,
    'lastHash',case when v_count=0 then v_genesis else v_previous end
  );
end
$$;

revoke all on function public.mta_verify_audit_integrity() from public,anon,authenticated;
grant execute on function public.mta_verify_audit_integrity() to service_role;

comment on function public.mta_verify_audit_integrity() is
  'Verifies immutable audit hashes and strictly increasing audit_sequence. Sequence gaps are valid because PostgreSQL nextval is non-transactional; hash-link continuity remains mandatory.';

commit;
