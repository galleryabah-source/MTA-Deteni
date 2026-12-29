-- Disposable integration fixture only. Creates isolated schema and synthetic rows.
-- This file is executed only by the P9.6 CI PostgreSQL service.
create schema if not exists p9_6_it;
grant usage on schema p9_6_it to authenticated, p9_6_authenticator;

create or replace function p9_6_it.current_actor_id() returns uuid
language sql stable
as $$
  select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

create table p9_6_it.mta_profiles (
  id uuid primary key,
  role text not null,
  display_name text,
  active boolean not null,
  must_change_password boolean not null default false,
  password_changed_at timestamptz,
  password_reset_at timestamptz
);

create table p9_6_it.mta_scopes (
  id uuid primary key,
  code text not null,
  name text not null,
  active boolean not null
);

create table p9_6_it.mta_profile_scopes (
  profile_id uuid not null references p9_6_it.mta_profiles(id),
  scope_id uuid not null references p9_6_it.mta_scopes(id),
  active boolean not null,
  primary key (profile_id, scope_id)
);

create table p9_6_it.mta_detainees (
  id uuid primary key,
  nid text not null,
  code text,
  name text not null,
  nationality text,
  status text not null,
  scope_id uuid not null references p9_6_it.mta_scopes(id),
  entry_year integer not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null,
  updated_at timestamptz not null
);

create or replace function p9_6_it.can_read_scope(target_scope uuid) returns boolean
language sql stable
as $fn$
  select exists (
    select 1
    from p9_6_it.mta_profile_scopes m
    join p9_6_it.mta_scopes s on s.id = m.scope_id
    where m.profile_id = p9_6_it.current_actor_id()
      and m.scope_id = target_scope
      and m.active and s.active
  )
$fn$;

alter table p9_6_it.mta_profiles enable row level security;
alter table p9_6_it.mta_profiles force row level security;
alter table p9_6_it.mta_profile_scopes enable row level security;
alter table p9_6_it.mta_profile_scopes force row level security;
alter table p9_6_it.mta_scopes enable row level security;
alter table p9_6_it.mta_scopes force row level security;
alter table p9_6_it.mta_detainees enable row level security;
alter table p9_6_it.mta_detainees force row level security;

create policy p9_6_it_profile_self on p9_6_it.mta_profiles
for select to authenticated
using (id = (p9_6_it.current_actor_id())::uuid and active);

create policy p9_6_it_membership_self on p9_6_it.mta_profile_scopes
for select to authenticated
using (
  profile_id = p9_6_it.current_actor_id()
  and active
  and exists (
    select 1 from p9_6_it.mta_profiles p
    where p.id = p9_6_it.current_actor_id() and p.active
  )
);

create policy p9_6_it_scope_membership on p9_6_it.mta_scopes
for select to authenticated
using (
  active and exists (
    select 1 from p9_6_it.mta_profile_scopes m
    where m.profile_id = (p9_6_it.current_actor_id())::uuid
      and m.scope_id = id and m.active
  )
);

create policy p9_6_it_detainee_scope_membership on p9_6_it.mta_detainees
for select to authenticated
using (p9_6_it.can_read_scope(scope_id));

grant select on all tables in schema p9_6_it to authenticated;

insert into p9_6_it.mta_profiles(id,role,display_name,active,must_change_password)
values
 ('11111111-1111-4111-8111-111111111111','EDITOR','Synthetic Actor A',true,false),
 ('44444444-4444-4444-8444-444444444444','VIEWER','Synthetic Actor B',true,false),
 ('99999999-9999-4999-8999-999999999999','VIEWER','Synthetic Inactive Actor',false,false);

insert into p9_6_it.mta_scopes(id,code,name,active)
values
 ('22222222-2222-4222-8222-222222222222','SCOPE-A','Synthetic Scope A',true),
 ('55555555-5555-4555-8555-555555555555','SCOPE-B','Synthetic Scope B',true),
 ('77777777-7777-4777-8777-777777777777','SCOPE-X','Synthetic Inactive Scope',false),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','SCOPE-C','Synthetic Scope C',true);

insert into p9_6_it.mta_profile_scopes(profile_id,scope_id,active)
values
 ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222',true),
 ('44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555',true),
 ('11111111-1111-4111-8111-111111111111','77777777-7777-4777-8777-777777777777',true),
 ('99999999-9999-4999-8999-999999999999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);

insert into p9_6_it.mta_detainees(id,nid,code,name,nationality,status,scope_id,entry_year,metadata,created_at,updated_at)
values
 ('33333333-3333-4333-8333-333333333333','SYN-A-0001','A-1','Synthetic Detainee A1','IDN','ACTIVE','22222222-2222-4222-8222-222222222222',2026,'{}','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
 ('33333333-3333-4333-8333-333333333334','SYN-A-0002','A-2','Synthetic Detainee A2','IDN','ACTIVE','22222222-2222-4222-8222-222222222222',2026,'{}','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
 ('66666666-6666-4666-8666-666666666666','SYN-B-0001','B-1','Synthetic Detainee B1','IDN','ACTIVE','55555555-5555-4555-8555-555555555555',2026,'{}','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
 ('88888888-8888-4888-8888-888888888888','SYN-X-0001','X-1','Synthetic Inactive Scope Detainee','IDN','ACTIVE','77777777-7777-4777-8777-777777777777',2026,'{}','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','SYN-C-0001','C-1','Synthetic Detainee for Inactive Actor RLS Test','IDN','ACTIVE','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2026,'{}','2026-12-02T00:00:00.000Z','2026-12-02T00:00:00.000Z');
