alter type public.split_rule add value if not exists 'per_unit';

alter table public.bill_types
  add column if not exists unit_rate numeric(12, 4);

alter table public.bills
  add column if not exists unit_rate numeric(12, 4);

update public.bill_types
set unit_label = 'units'
where unit_label is null
  and lower(name) in ('electricity', 'water');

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
    (hid, 'Water', 'equal', 'units'),
    (hid, 'Gas', 'equal', null);

  return hid;
end;
$$;
