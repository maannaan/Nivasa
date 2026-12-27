create or replace function public.accept_invite(p_token text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.household_invites%rowtype;
  uid uuid := auth.uid();
  existing_occupant uuid;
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

  select id into existing_occupant
  from public.occupants
  where household_id = inv.household_id
    and kind = 'family'
    and user_id is null
    and lower(name) = lower(trim(p_display_name))
  limit 1;

  if existing_occupant is null then
    insert into public.occupants (household_id, name, kind, user_id)
    values (inv.household_id, trim(p_display_name), 'family', uid);
  else
    update public.occupants
    set user_id = uid
    where id = existing_occupant;
  end if;

  update public.household_invites
  set used_by = uid, used_at = now()
  where id = inv.id;

  return inv.household_id;
end;
$$;
