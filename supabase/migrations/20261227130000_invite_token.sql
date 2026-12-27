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
  tok := replace(gen_random_uuid()::text, '-', '');
  insert into public.household_invites (household_id, token, created_by)
  values (hid, tok, auth.uid());
  return tok;
end;
$$;
