begin;

select plan(12);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  created_at, updated_at, raw_app_meta_data, raw_user_meta_data
) values
  ('00000000-0000-0000-0000-000000000000', '90000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated', 'rls-owner@example.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('00000000-0000-0000-0000-000000000000', '90000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated', 'rls-staff@example.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('00000000-0000-0000-0000-000000000000', '90000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated', 'rls-executive@example.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('00000000-0000-0000-0000-000000000000', '90000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated', 'rls-manager@example.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}'),
  ('00000000-0000-0000-0000-000000000000', '90000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated', 'rls-admin@example.test', '', now(), now(), now(), '{"provider":"email","providers":["email"]}', '{}')
on conflict (id) do nothing;

insert into public.clients (id, name) values
  ('91000000-0000-4000-8000-000000000001', 'TEST ONLY — Client A'),
  ('91000000-0000-4000-8000-000000000002', 'TEST ONLY — Client B')
on conflict (id) do nothing;

insert into public.locations (id, client_id, name) values
  ('92000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'TEST ONLY — A location'),
  ('92000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000002', 'TEST ONLY — B location 1'),
  ('92000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000002', 'TEST ONLY — B location 2')
on conflict (id) do nothing;

insert into public.memberships (id, user_id, client_id, role) values
  ('93000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000001', 'client_owner'),
  ('93000000-0000-4000-8000-000000000002', '90000000-0000-4000-8000-000000000002', '91000000-0000-4000-8000-000000000002', 'client_staff'),
  ('93000000-0000-4000-8000-000000000003', '90000000-0000-4000-8000-000000000003', '91000000-0000-4000-8000-000000000001', 'operations_executive'),
  ('93000000-0000-4000-8000-000000000004', '90000000-0000-4000-8000-000000000004', null, 'operations_manager'),
  ('93000000-0000-4000-8000-000000000005', '90000000-0000-4000-8000-000000000005', null, 'admin')
on conflict (id) do nothing;

insert into public.membership_locations (membership_id, location_id)
values ('93000000-0000-4000-8000-000000000002', '92000000-0000-4000-8000-000000000002')
on conflict do nothing;

insert into public.work_items (
  id, client_id, location_id, type, title, client_note, completed_at, visible_to_client
) values (
  '94000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000002',
  '92000000-0000-4000-8000-000000000002',
  'other',
  'TEST ONLY — Client B work item',
  'Test fixture; not a real business activity.',
  now(),
  true
)
on conflict (id) do nothing;
insert into public.work_items (
  id, client_id, location_id, type, title, client_note, completed_at, visible_to_client
) values (
  '94000000-0000-4000-8000-000000000002',
  '91000000-0000-4000-8000-000000000002',
  '92000000-0000-4000-8000-000000000003',
  'other',
  'TEST ONLY — Unassigned B location work',
  'Test fixture for location-level authorization.',
  now(),
  true
)
on conflict (id) do nothing;

insert into public.targets (id, client_id, location_id, metric_key, target_value, period, starts_on)
values (
  '95000000-0000-4000-8000-000000000001',
  '91000000-0000-4000-8000-000000000002',
  '92000000-0000-4000-8000-000000000003',
  'mapzy_sample_target',
  1,
  'month',
  current_date
)
on conflict (id) do nothing;

set local role authenticated;
select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000001', true);
select is(
  (select count(*)::int from public.clients where id in ('91000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002')),
  1,
  'client owner cannot read another client'
);
select is(
  (select count(*)::int from public.clients where id = '91000000-0000-4000-8000-000000000002'),
  0,
  'client owner cannot fetch another client by direct ID'
);
select is(
  (select count(*)::int from public.work_items where client_id = '91000000-0000-4000-8000-000000000002'),
  0,
  'client owner cannot fetch another client work by direct API filter'
);

select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000002', true);
select is(
  (select count(*)::int from public.locations where client_id = '91000000-0000-4000-8000-000000000002'),
  1,
  'client staff sees only explicitly assigned locations'
);
select is(
  (select count(*)::int from public.locations where id = '92000000-0000-4000-8000-000000000003'),
  0,
  'client staff cannot fetch an unassigned location by direct ID'
);
select is(
  (select count(*)::int from public.work_items where id = '94000000-0000-4000-8000-000000000002'),
  0,
  'client staff cannot fetch work for an unassigned location'
);
select is(
  (select count(*)::int from public.targets where id = '95000000-0000-4000-8000-000000000001'),
  0,
  'client staff cannot fetch targets for an unassigned location'
);

select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000003', true);
select is(
  (select count(*)::int from public.clients where id in ('91000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002')),
  1,
  'operations executive sees assigned client only'
);

select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000004', true);
select is(
  (select count(*)::int from public.clients where id in ('91000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002')),
  2,
  'operations manager can access all clients'
);

select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000005', true);
select is(
  (select count(*)::int from public.clients where id in ('91000000-0000-4000-8000-000000000001', '91000000-0000-4000-8000-000000000002')),
  2,
  'admin can access all clients'
);

reset role;
select ok(
  public.revoke_membership(
    '93000000-0000-4000-8000-000000000001',
    '90000000-0000-4000-8000-000000000004'
  ),
  'revocation function records and disables the assignment'
);
set local role authenticated;
select set_config('request.jwt.claim.sub', '90000000-0000-4000-8000-000000000001', true);
select is(
  (select count(*)::int from public.clients where id = '91000000-0000-4000-8000-000000000001'),
  0,
  'revoked membership loses access on the next query'
);

select * from finish();
rollback;
