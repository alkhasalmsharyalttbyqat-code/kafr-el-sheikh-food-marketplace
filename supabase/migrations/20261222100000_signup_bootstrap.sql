-- P3 · account bootstrap on signup (section 9.3 / 9.4).
-- Every new auth user gets a profile and the customer role, server-side.
-- Nothing supplied by the client can change that role.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), '');
  if v_name is not null and length(v_name) < 2 then
    v_name := null;
  end if;

  insert into public.profiles (id, full_name, email)
  values (new.id, left(v_name, 120), nullif(btrim(new.email), ''))
  on conflict (id) do nothing;

  insert into public.user_platform_roles (user_id, role, city_id)
  values (new.id, 'customer', null)
  on conflict do nothing;

  return null;
end;
$$;

comment on function public.handle_new_user() is
  'Creates the profile and the customer role for a new auth user. Role is never taken from user metadata.';

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
