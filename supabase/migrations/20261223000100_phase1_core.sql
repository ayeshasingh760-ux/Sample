create extension if not exists pgcrypto with schema extensions;

create type public.portal_role as enum (
  'client_owner',
  'client_staff',
  'operations_executive',
  'operations_manager',
  'admin'
);

create type public.membership_status as enum ('active', 'revoked');
create type public.google_connection_status as enum ('not_connected', 'connected', 'expired', 'error', 'disconnected');
create type public.work_item_type as enum ('photos', 'posts', 'review_replies', 'profile_updates', 'keywords', 'other');
create type public.consent_action as enum ('review_reply', 'profile_edit');

create table public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  phone text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  status text not null default 'active' check (status in ('active', 'paused', 'closed')),
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  address text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, client_id)
);
create index locations_client_id_idx on public.locations (client_id);

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  client_id uuid references public.clients (id) on delete cascade,
  role public.portal_role not null,
  status public.membership_status not null default 'active',
  invited_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  constraint membership_scope_matches_role check (
    (role in ('admin', 'operations_manager') and client_id is null)
    or (role in ('client_owner', 'client_staff', 'operations_executive') and client_id is not null)
  ),
  constraint membership_revocation_consistent check (
    (status = 'active' and revoked_at is null)
    or (status = 'revoked' and revoked_at is not null)
  ),
  unique (user_id, client_id, role)
);
create index memberships_user_active_idx on public.memberships (user_id, status);
create index memberships_client_active_idx on public.memberships (client_id, status);
create unique index memberships_global_role_unique_idx
  on public.memberships (user_id, role) where client_id is null;

create table public.membership_locations (
  membership_id uuid not null references public.memberships (id) on delete cascade,
  location_id uuid not null references public.locations (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (membership_id, location_id)
);

create table public.google_connections (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  location_id uuid not null unique,
  status public.google_connection_status not null default 'not_connected',
  google_account_resource text,
  google_location_resource text,
  access_token_ciphertext bytea,
  refresh_token_ciphertext bytea,
  encryption_key_version text,
  last_checked_at timestamptz,
  last_successful_fetch_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (location_id, client_id) references public.locations (id, client_id) on delete cascade,
  constraint encrypted_tokens_stay_server_side check (
    (access_token_ciphertext is null or octet_length(access_token_ciphertext) > 0)
    and (refresh_token_ciphertext is null or octet_length(refresh_token_ciphertext) > 0)
  )
);
create index google_connections_client_id_idx on public.google_connections (client_id);

create table public.google_cache (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  request_key text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint google_cache_expiry_window check (
    expires_at > fetched_at and expires_at <= fetched_at + interval '29 days'
  ),
  unique (location_id, request_key)
);
create index google_cache_expiry_idx on public.google_cache (expires_at);

create table public.work_items (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  location_id uuid,
  type public.work_item_type not null default 'other',
  title text not null check (length(trim(title)) between 1 and 180),
  client_note text,
  internal_note text,
  completed_at timestamptz,
  visible_to_client boolean not null default false,
  is_sample boolean not null default false,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (location_id, client_id) references public.locations (id, client_id) on delete cascade,
  constraint client_visible_work_has_note check (
    not visible_to_client or (completed_at is not null and client_note is not null and length(trim(client_note)) > 0)
  )
);
create index work_items_client_completed_idx on public.work_items (client_id, completed_at desc);

create table public.targets (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  location_id uuid,
  metric_key text not null,
  target_value numeric not null check (target_value >= 0),
  period text not null check (period in ('week', 'month', 'quarter', 'year')),
  starts_on date not null,
  ends_on date,
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (location_id, client_id) references public.locations (id, client_id) on delete cascade,
  check (ends_on is null or ends_on >= starts_on)
);

create table public.consents (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  location_id uuid,
  action public.consent_action not null,
  subject_reference text not null,
  consent_text text not null,
  granted_by uuid not null references public.users (id) on delete restrict,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  foreign key (location_id, client_id) references public.locations (id, client_id) on delete cascade,
  check (revoked_at is null or revoked_at >= granted_at)
);
create index consents_subject_active_idx on public.consents (client_id, action, subject_reference, revoked_at);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  notification_type text not null,
  channel text not null check (channel in ('email', 'whatsapp', 'in_app')),
  enabled boolean not null default true,
  opted_out_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_user_client_idx on public.notifications (user_id, client_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_user_id uuid references public.users (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_client_created_idx on public.audit_log (client_id, created_at desc);

create table public.google_cache_deletion_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  completed_at timestamptz not null default now(),
  deleted_rows integer not null check (deleted_rows >= 0)
);

create or replace function public.create_client_with_locations(
  client_name text,
  location_names text[],
  acting_user_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_client_id uuid;
begin
  if length(trim(client_name)) not between 1 and 160
    or coalesce(cardinality(location_names), 0) not between 1 and 100
    or exists (
      select 1 from unnest(location_names) as location_item(name)
      where length(trim(location_item.name)) not between 1 and 160
    ) then
    raise exception 'Invalid client or location details';
  end if;

  insert into public.clients (name) values (trim(client_name))
  returning id into created_client_id;
  insert into public.locations (client_id, name)
  select created_client_id, trim(location_item.name)
  from unnest(location_names) as location_item(name);
  insert into public.audit_log (actor_user_id, client_id, action, target_type, target_id, details)
  values (
    acting_user_id,
    created_client_id,
    'client.created',
    'client',
    created_client_id::text,
    jsonb_build_object('location_count', cardinality(location_names))
  );
  return created_client_id;
end;
$$;
revoke execute on function public.create_client_with_locations(text, text[], uuid) from public, anon, authenticated;
grant execute on function public.create_client_with_locations(text, text[], uuid) to service_role;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger users_touch_updated_at before update on public.users
for each row execute function public.touch_updated_at();
create trigger clients_touch_updated_at before update on public.clients
for each row execute function public.touch_updated_at();
create trigger locations_touch_updated_at before update on public.locations
for each row execute function public.touch_updated_at();
create trigger google_connections_touch_updated_at before update on public.google_connections
for each row execute function public.touch_updated_at();
create trigger work_items_touch_updated_at before update on public.work_items
for each row execute function public.touch_updated_at();
create trigger notifications_touch_updated_at before update on public.notifications
for each row execute function public.touch_updated_at();

create or replace function public.sync_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.users (id, email, phone, display_name)
  values (
    new.id,
    lower(new.email),
    new.phone,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do update set
    email = excluded.email,
    phone = excluded.phone,
    display_name = coalesce(excluded.display_name, public.users.display_name);
  return new;
end;
$$;

create trigger on_auth_user_created
after insert or update of email, phone, raw_user_meta_data on auth.users
for each row execute function public.sync_auth_user();

create or replace function public.has_global_role(allowed_roles public.portal_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.client_id is null
      and m.status = 'active'
      and m.role = any (allowed_roles)
  );
$$;

create or replace function public.can_access_client(target_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
    or exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.client_id = target_client_id
        and m.status = 'active'
    );
$$;

create or replace function public.can_manage_client(target_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
    or exists (
      select 1
      from public.memberships m
      where m.user_id = auth.uid()
        and m.client_id = target_client_id
        and m.status = 'active'
        and m.role = 'operations_executive'
    );
$$;

create or replace function public.has_client_role(target_client_id uuid, allowed_roles public.portal_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.client_id = target_client_id
      and m.status = 'active'
      and m.role = any (allowed_roles)
  );
$$;

create or replace function public.can_access_location(target_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.locations l
    where l.id = target_location_id
      and public.can_access_client(l.client_id)
      and (
        public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
        or exists (
          select 1
          from public.memberships m
          where m.user_id = auth.uid()
            and m.client_id = l.client_id
            and m.status = 'active'
            and m.role in ('client_owner', 'operations_executive')
        )
        or exists (
          select 1
          from public.membership_locations ml
          join public.memberships m on m.id = ml.membership_id
          where ml.location_id = l.id
            and m.user_id = auth.uid()
            and m.client_id = l.client_id
            and m.status = 'active'
            and m.role = 'client_staff'
        )
      )
  );
$$;

create or replace function public.can_view_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_user_id = auth.uid()
    or public.has_global_role(array['admin', 'operations_manager']::public.portal_role[]);
$$;

revoke execute on function public.has_global_role(public.portal_role[]) from public, anon;
revoke execute on function public.can_access_client(uuid) from public, anon;
revoke execute on function public.can_manage_client(uuid) from public, anon;
revoke execute on function public.has_client_role(uuid, public.portal_role[]) from public, anon;
revoke execute on function public.can_access_location(uuid) from public, anon;
revoke execute on function public.can_view_user(uuid) from public, anon;
grant execute on function public.has_global_role(public.portal_role[]) to authenticated;
grant execute on function public.can_access_client(uuid) to authenticated;
grant execute on function public.can_manage_client(uuid) to authenticated;
grant execute on function public.has_client_role(uuid, public.portal_role[]) to authenticated;
grant execute on function public.can_access_location(uuid) to authenticated;
grant execute on function public.can_view_user(uuid) to authenticated;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
revoke execute on function public.sync_auth_user() from public, anon, authenticated;

create or replace function public.assign_membership(
  target_user_id uuid,
  target_client_id uuid,
  target_role public.portal_role,
  target_invited_by uuid,
  target_location_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_membership_id uuid;
begin
  if target_role not in ('client_owner', 'client_staff', 'operations_executive') then
    raise exception 'Unsupported client assignment role';
  end if;
  if target_role = 'client_staff' and coalesce(cardinality(target_location_ids), 0) = 0 then
    raise exception 'Client staff must have at least one location';
  end if;
  if exists (
    select 1
    from unnest(coalesce(target_location_ids, array[]::uuid[])) selected(location_id)
    left join public.locations l on l.id = selected.location_id
    where l.id is null or l.client_id <> target_client_id
  ) then
    raise exception 'Assigned locations must belong to the selected client';
  end if;

  insert into public.memberships (user_id, client_id, role, status, invited_by, revoked_at)
  values (target_user_id, target_client_id, target_role, 'active', target_invited_by, null)
  on conflict (user_id, client_id, role) do update set
    status = 'active',
    invited_by = excluded.invited_by,
    revoked_at = null
  returning id into assigned_membership_id;

  delete from public.membership_locations where membership_id = assigned_membership_id;
  if target_role = 'client_staff' then
    insert into public.membership_locations (membership_id, location_id)
    select assigned_membership_id, selected.location_id
    from unnest(target_location_ids) selected(location_id);
  end if;
  insert into public.audit_log (actor_user_id, client_id, action, target_type, target_id, details)
  values (
    target_invited_by,
    target_client_id,
    'membership.assigned',
    'membership',
    assigned_membership_id::text,
    jsonb_build_object('role', target_role, 'location_count', cardinality(coalesce(target_location_ids, array[]::uuid[])))
  );
  return assigned_membership_id;
end;
$$;
revoke execute on function public.assign_membership(uuid, uuid, public.portal_role, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.assign_membership(uuid, uuid, public.portal_role, uuid, uuid[]) to service_role;

create or replace function public.assign_global_membership(
  target_user_id uuid,
  target_role public.portal_role,
  target_invited_by uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  assigned_membership_id uuid;
begin
  if target_role not in ('admin', 'operations_manager') then
    raise exception 'Unsupported global role';
  end if;
  insert into public.memberships (user_id, client_id, role, status, invited_by, revoked_at)
  values (target_user_id, null, target_role, 'active', target_invited_by, null)
  on conflict (user_id, role) where client_id is null do update set
    status = 'active',
    invited_by = excluded.invited_by,
    revoked_at = null
  returning id into assigned_membership_id;
  insert into public.audit_log (actor_user_id, action, target_type, target_id, details)
  values (
    target_invited_by,
    'membership.assigned',
    'membership',
    assigned_membership_id::text,
    jsonb_build_object('role', target_role)
  );
  return assigned_membership_id;
end;
$$;
revoke execute on function public.assign_global_membership(uuid, public.portal_role, uuid) from public, anon, authenticated;
grant execute on function public.assign_global_membership(uuid, public.portal_role, uuid) to service_role;

create or replace function public.revoke_membership(target_membership_id uuid, acting_user_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  target public.memberships%rowtype;
  active_admins integer;
begin
  perform pg_advisory_xact_lock(hashtext('mapzy-last-admin'));
  select * into target
  from public.memberships m
  where m.id = target_membership_id
  for update;
  if not found or target.status = 'revoked' then
    return false;
  end if;

  if target.client_id is null and target.role = 'admin' then
    select count(*) into active_admins
    from public.memberships m
    where m.client_id is null and m.role = 'admin' and m.status = 'active';
    if active_admins <= 1 then
      raise exception 'The last active admin cannot be removed';
    end if;
  end if;

  update public.memberships
  set status = 'revoked', revoked_at = now()
  where id = target_membership_id;
  insert into public.audit_log (actor_user_id, client_id, action, target_type, target_id)
  values (acting_user_id, target.client_id, 'membership.revoked', 'membership', target_membership_id::text);
  return true;
end;
$$;
revoke execute on function public.revoke_membership(uuid, uuid) from public, anon, authenticated;
grant execute on function public.revoke_membership(uuid, uuid) to service_role;

create or replace function public.purge_expired_google_cache()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
begin
  delete from public.google_cache where expires_at <= now();
  get diagnostics removed = row_count;
  insert into public.google_cache_deletion_runs (deleted_rows) values (removed);
  return removed;
end;
$$;

alter table public.users enable row level security;
alter table public.clients enable row level security;
alter table public.locations enable row level security;
alter table public.memberships enable row level security;
alter table public.membership_locations enable row level security;
alter table public.google_connections enable row level security;
alter table public.google_cache enable row level security;
alter table public.work_items enable row level security;
alter table public.targets enable row level security;
alter table public.consents enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_log enable row level security;
alter table public.google_cache_deletion_runs enable row level security;

create policy "users read own or shared client members" on public.users
for select to authenticated using (public.can_view_user(id));
create policy "users update own profile only" on public.users
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy "clients visible only to members and operations" on public.clients
for select to authenticated using (public.can_access_client(id));
create policy "global operations create clients" on public.clients
for insert to authenticated with check (
  public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
);
create policy "global operations update clients" on public.clients
for update to authenticated using (
  public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
) with check (
  public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
);
create policy "global operations delete clients" on public.clients
for delete to authenticated using (
  public.has_global_role(array['admin']::public.portal_role[])
);

create policy "locations respect client and location assignment" on public.locations
for select to authenticated using (public.can_access_location(id));
create policy "operations create locations for assigned clients" on public.locations
for insert to authenticated with check (public.can_manage_client(client_id));
create policy "operations update locations for assigned clients" on public.locations
for update to authenticated using (public.can_manage_client(client_id))
with check (public.can_manage_client(client_id));
create policy "global operations delete locations" on public.locations
for delete to authenticated using (
  public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
);

create policy "members read self or their client roster" on public.memberships
for select to authenticated using (
  user_id = auth.uid()
  or (client_id is not null and public.has_client_role(client_id, array['client_owner']::public.portal_role[]))
  or public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
);

create policy "members read assigned location grants" on public.membership_locations
for select to authenticated using (
  exists (
    select 1 from public.memberships m
    where m.id = membership_id
      and (
        m.user_id = auth.uid()
        or (m.client_id is not null and public.has_client_role(m.client_id, array['client_owner']::public.portal_role[]))
        or public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
      )
  )
);

create policy "work visible to assigned client members" on public.work_items
for select to authenticated using (
  public.can_access_client(client_id)
  and (
    public.can_manage_client(client_id)
    or public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
    or (
      visible_to_client
      and (
        public.has_client_role(client_id, array['client_owner']::public.portal_role[])
        or (location_id is not null and public.can_access_location(location_id))
      )
    )
  )
);
create policy "assigned operations log work" on public.work_items
for insert to authenticated with check (
  created_by = auth.uid()
  and public.can_manage_client(client_id)
);
create policy "operations update work" on public.work_items
for update to authenticated using (public.can_manage_client(client_id))
with check (public.can_manage_client(client_id));
create policy "global operations delete work" on public.work_items
for delete to authenticated using (
  public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
);

create policy "targets visible within authorized client" on public.targets
for select to authenticated using (
  public.can_access_client(client_id)
  and (
    public.can_manage_client(client_id)
    or (location_id is not null and public.can_access_location(location_id))
    or (
      location_id is null
      and public.has_client_role(client_id, array['client_owner']::public.portal_role[])
    )
  )
);
create policy "operations manage targets" on public.targets
for all to authenticated
using (public.can_manage_client(client_id))
with check (public.can_manage_client(client_id));

create policy "consents visible to client and assigned operations" on public.consents
for select to authenticated using (
  public.can_access_client(client_id)
  and (
    public.has_client_role(client_id, array['client_owner']::public.portal_role[])
    or public.can_manage_client(client_id)
    or public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
  )
);
create policy "client owners grant specific consent" on public.consents
for insert to authenticated with check (
  granted_by = auth.uid()
  and public.has_client_role(client_id, array['client_owner']::public.portal_role[])
);
create or replace function public.revoke_consent(target_consent_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  update public.consents
  set revoked_at = now()
  where id = target_consent_id
    and revoked_at is null
    and public.has_client_role(client_id, array['client_owner']::public.portal_role[]);
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke execute on function public.revoke_consent(uuid) from public, anon;
grant execute on function public.revoke_consent(uuid) to authenticated;

create policy "users read own notifications" on public.notifications
for select to authenticated using (
  user_id = auth.uid() and public.can_access_client(client_id)
);
create policy "users manage own notification preferences" on public.notifications
for all to authenticated
using (user_id = auth.uid() and public.can_access_client(client_id))
with check (user_id = auth.uid() and public.can_access_client(client_id));

create policy "operations read audit records" on public.audit_log
for select to authenticated using (
  public.has_global_role(array['admin', 'operations_manager']::public.portal_role[])
  or (client_id is not null and public.can_manage_client(client_id))
);

revoke all on public.users, public.clients, public.locations, public.memberships,
  public.membership_locations, public.google_connections, public.google_cache,
  public.work_items, public.targets, public.consents, public.notifications,
  public.audit_log, public.google_cache_deletion_runs from anon, authenticated;
grant select on public.users to authenticated;
grant update (display_name) on public.users to authenticated;
grant select, insert, update, delete on public.clients, public.locations to authenticated;
grant select on public.memberships, public.membership_locations to authenticated;
grant select, insert, update, delete on public.work_items, public.targets to authenticated;
grant select, insert on public.consents to authenticated;
grant select, insert, update, delete on public.notifications to authenticated;
grant select on public.audit_log to authenticated;

revoke all on public.google_cache from anon, authenticated;
revoke all on public.google_cache_deletion_runs from anon, authenticated;
revoke all on public.google_connections from anon, authenticated;
revoke execute on function public.purge_expired_google_cache() from public, anon, authenticated;
grant execute on function public.purge_expired_google_cache() to service_role;

comment on column public.google_connections.access_token_ciphertext is
  'Application-encrypted token only. Service role access only; never return it to a browser.';
comment on column public.google_connections.refresh_token_ciphertext is
  'Application-encrypted token only. Service role access only; never return it to a browser.';

insert into public.clients (id, name, is_sample) values
  ('10000000-0000-4000-8000-000000000001', 'SAMPLE CLIENT — Cedar Street Bakery', true),
  ('10000000-0000-4000-8000-000000000002', 'SAMPLE CLIENT — Harborlight Dental Group', true);

insert into public.locations (id, client_id, name, address, is_sample) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'SAMPLE LOCATION — Cedar Street Bakery', 'Sample address — not a real business', true),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'SAMPLE LOCATION — Harborlight Dental, North', 'Sample address — not a real business', true),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'SAMPLE LOCATION — Harborlight Dental, Central', 'Sample address — not a real business', true),
  ('20000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000002', 'SAMPLE LOCATION — Harborlight Dental, South', 'Sample address — not a real business', true);

insert into public.work_items (
  client_id, location_id, type, title, client_note, completed_at, visible_to_client, is_sample
) values (
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'photos',
  'SAMPLE WORK — Added updated storefront photos',
  'Sample entry only. No work was completed for a real business.',
  now(),
  true,
  true
);
