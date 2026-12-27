-- Ghar Khata household billing schema

create extension if not exists pgcrypto;

create type public.occupant_kind as enum ('family', 'tenant');
create type public.split_rule as enum ('equal', 'meter', 'weighted', 'custom', 'family_only');
create type public.month_status as enum ('draft', 'locked');
create type public.member_role as enum ('owner', 'member');

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'member',
  display_name text not null,
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

create unique index household_members_one_household_per_user
  on public.household_members (user_id);

create table public.household_invites (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  token text not null unique,
  created_by uuid not null references auth.users (id),
  expires_at timestamptz not null default (now() + interval '14 days'),
  used_by uuid references auth.users (id),
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.units (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  occupant_count integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.occupants (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  kind public.occupant_kind not null,
  phone text,
  unit_id uuid references public.units (id) on delete set null,
  user_id uuid references auth.users (id) on delete set null,
  monthly_rent numeric(12, 2) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.bill_types (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null,
  default_rule public.split_rule not null default 'equal',
  unit_label text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.bill_type_weights (
  bill_type_id uuid not null references public.bill_types (id) on delete cascade,
  occupant_id uuid not null references public.occupants (id) on delete cascade,
  weight numeric(12, 4) not null default 1,
  primary key (bill_type_id, occupant_id)
);

create table public.months (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  year integer not null,
  month integer not null check (month between 1 and 12),
  status public.month_status not null default 'draft',
  created_at timestamptz not null default now(),
  unique (household_id, year, month)
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month_id uuid not null references public.months (id) on delete cascade,
  bill_type_id uuid not null references public.bill_types (id),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  due_date date,
  split_rule public.split_rule not null,
  notes text,
  main_previous_reading numeric(12, 2),
  main_current_reading numeric(12, 2),
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.meter_readings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete cascade,
  occupant_id uuid not null references public.occupants (id) on delete cascade,
  previous_reading numeric(12, 2) not null default 0,
  current_reading numeric(12, 2) not null default 0,
  unique (bill_id, occupant_id)
);

create table public.bill_shares (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete cascade,
  occupant_id uuid not null references public.occupants (id) on delete cascade,
  amount numeric(12, 2) not null,
  units_used numeric(12, 2),
  note text,
  unique (bill_id, occupant_id)
);

create table public.bill_files (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete cascade,
  bucket text not null,
  object_key text not null,
  file_name text not null,
  content_type text not null,
  size_bytes integer not null,
  uploaded_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.rent_charges (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month_id uuid not null references public.months (id) on delete cascade,
  occupant_id uuid not null references public.occupants (id) on delete cascade,
  amount numeric(12, 2) not null,
  due_date date,
  unique (month_id, occupant_id)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month_id uuid not null references public.months (id) on delete cascade,
  occupant_id uuid not null references public.occupants (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text,
  note text,
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.family_expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  month_id uuid not null references public.months (id) on delete cascade,
  title text not null,
  amount numeric(12, 2) not null check (amount >= 0),
  paid_by uuid not null references public.occupants (id),
  spent_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);

create table public.expense_splits (
  expense_id uuid not null references public.family_expenses (id) on delete cascade,
  occupant_id uuid not null references public.occupants (id) on delete cascade,
  amount numeric(12, 2) not null,
  household_id uuid not null references public.households (id) on delete cascade,
  primary key (expense_id, occupant_id)
);

create index occupants_household_idx on public.occupants (household_id);
create index bills_month_idx on public.bills (month_id);
create index payments_month_idx on public.payments (month_id);
create index family_expenses_month_idx on public.family_expenses (month_id);

create or replace function public.is_household_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = hid
      and user_id = auth.uid()
  );
$$;

create or replace function public.is_household_owner(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members
    where household_id = hid
      and user_id = auth.uid()
      and role = 'owner'
  );
$$;

create or replace function public.current_household_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select household_id
  from public.household_members
  where user_id = auth.uid()
  limit 1;
$$;

create or replace function public.create_household(p_name text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'Already belongs to a household';
  end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_display_name), '') = '' then
    raise exception 'Household name and your name are required';
  end if;

  insert into public.households (name, created_by)
  values (trim(p_name), uid)
  returning id into hid;

  insert into public.household_members (household_id, user_id, role, display_name)
  values (hid, uid, 'owner', trim(p_display_name));

  insert into public.occupants (household_id, name, kind, user_id)
  values (hid, trim(p_display_name), 'family', uid);

  insert into public.bill_types (household_id, name, default_rule, unit_label)
  values
    (hid, 'Electricity', 'meter', 'units'),
    (hid, 'Water', 'equal', null),
    (hid, 'Gas', 'equal', null);

  return hid;
end;
$$;

create or replace function public.create_invite()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  tok text;
begin
  hid := public.current_household_id();
  if hid is null or not public.is_household_owner(hid) then
    raise exception 'Only the household owner can invite family';
  end if;
  tok := encode(gen_random_bytes(16), 'hex');
  insert into public.household_invites (household_id, token, created_by)
  values (hid, tok, auth.uid());
  return tok;
end;
$$;

create or replace function public.accept_invite(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.household_invites%rowtype;
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not authenticated';
  end if;
  if exists (select 1 from public.household_members where user_id = uid) then
    raise exception 'Already belongs to a household';
  end if;
  if coalesce(trim(p_display_name), '') = '' then
    raise exception 'Your name is required';
  end if;

  select * into inv
  from public.household_invites
  where token = p_token
  for update;

  if not found then
    raise exception 'Invite not found';
  end if;
  if inv.used_by is not null then
    raise exception 'Invite already used';
  end if;
  if inv.expires_at < now() then
    raise exception 'Invite expired';
  end if;

  insert into public.household_members (household_id, user_id, role, display_name)
  values (inv.household_id, uid, 'member', trim(p_display_name));

  insert into public.occupants (household_id, name, kind, user_id)
  values (inv.household_id, trim(p_display_name), 'family', uid);

  update public.household_invites
  set used_by = uid, used_at = now()
  where id = inv.id;

  return inv.household_id;
end;
$$;

create or replace function public.ensure_month(p_year integer, p_month integer)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
  mid uuid;
begin
  hid := public.current_household_id();
  if hid is null then
    raise exception 'No household';
  end if;

  insert into public.months (household_id, year, month)
  values (hid, p_year, p_month)
  on conflict (household_id, year, month) do update
    set year = excluded.year
  returning id into mid;

  insert into public.rent_charges (household_id, month_id, occupant_id, amount, due_date)
  select hid, mid, o.id, o.monthly_rent, make_date(p_year, p_month, 5)
  from public.occupants o
  where o.household_id = hid
    and o.kind = 'tenant'
    and o.active = true
  on conflict (month_id, occupant_id) do nothing;

  return mid;
end;
$$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.units enable row level security;
alter table public.occupants enable row level security;
alter table public.bill_types enable row level security;
alter table public.bill_type_weights enable row level security;
alter table public.months enable row level security;
alter table public.bills enable row level security;
alter table public.meter_readings enable row level security;
alter table public.bill_shares enable row level security;
alter table public.bill_files enable row level security;
alter table public.rent_charges enable row level security;
alter table public.payments enable row level security;
alter table public.family_expenses enable row level security;
alter table public.expense_splits enable row level security;

create policy households_select on public.households
  for select using (public.is_household_member(id));
create policy households_update on public.households
  for update using (public.is_household_owner(id));

create policy members_select on public.household_members
  for select using (public.is_household_member(household_id));

create policy invites_select on public.household_invites
  for select using (public.is_household_owner(household_id));

create policy units_all on public.units
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy occupants_all on public.occupants
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy bill_types_all on public.bill_types
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy bill_type_weights_all on public.bill_type_weights
  for all using (
    exists (
      select 1 from public.bill_types bt
      where bt.id = bill_type_id and public.is_household_member(bt.household_id)
    )
  )
  with check (
    exists (
      select 1 from public.bill_types bt
      where bt.id = bill_type_id and public.is_household_member(bt.household_id)
    )
  );

create policy months_all on public.months
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy bills_all on public.bills
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy meter_readings_all on public.meter_readings
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy bill_shares_all on public.bill_shares
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy bill_files_all on public.bill_files
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy rent_charges_all on public.rent_charges
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy payments_all on public.payments
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy family_expenses_all on public.family_expenses
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

create policy expense_splits_all on public.expense_splits
  for all using (public.is_household_member(household_id))
  with check (public.is_household_member(household_id));

grant usage on schema public to anon, authenticated;
grant execute on function public.is_household_member(uuid) to authenticated;
grant execute on function public.is_household_owner(uuid) to authenticated;
grant execute on function public.current_household_id() to authenticated;
grant execute on function public.create_household(text, text) to authenticated;
grant execute on function public.create_invite() to authenticated;
grant execute on function public.accept_invite(text, text) to authenticated;
grant execute on function public.ensure_month(integer, integer) to authenticated;

grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;
grant select on public.household_invites to authenticated;
grant select, insert, update, delete on public.units to authenticated;
grant select, insert, update, delete on public.occupants to authenticated;
grant select, insert, update, delete on public.bill_types to authenticated;
grant select, insert, update, delete on public.bill_type_weights to authenticated;
grant select, insert, update, delete on public.months to authenticated;
grant select, insert, update, delete on public.bills to authenticated;
grant select, insert, update, delete on public.meter_readings to authenticated;
grant select, insert, update, delete on public.bill_shares to authenticated;
grant select, insert, update, delete on public.bill_files to authenticated;
grant select, insert, update, delete on public.rent_charges to authenticated;
grant select, insert, update, delete on public.payments to authenticated;
grant select, insert, update, delete on public.family_expenses to authenticated;
grant select, insert, update, delete on public.expense_splits to authenticated;
