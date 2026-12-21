-- P3 · account lifecycle RPCs: invites, role grants and blocking.
-- Every function is SECURITY DEFINER with a pinned search_path and only
-- executable by authenticated callers; authorization is decided in SQL.

create or replace function public.accept_restaurant_invite(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_invite public.restaurant_invites;
  v_email text;
  v_hash text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_token is null or length(p_token) < 20 then
    raise exception 'INVITE_INVALID' using errcode = '22023';
  end if;

  v_hash := encode(extensions.digest(p_token, 'sha256'), 'hex');

  select * into v_invite
  from public.restaurant_invites
  where token_hash = v_hash
  for update;

  if not found then
    raise exception 'INVITE_INVALID' using errcode = '22023';
  end if;

  if v_invite.accepted_at is not null then
    raise exception 'INVITE_ALREADY_USED' using errcode = '22023';
  end if;

  if v_invite.expires_at <= now() then
    raise exception 'INVITE_EXPIRED' using errcode = '22023';
  end if;

  select u.email into v_email from auth.users u where u.id = v_uid;

  if lower(coalesce(v_email, '')) <> lower(v_invite.email) then
    raise exception 'INVITE_EMAIL_MISMATCH' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = v_invite.restaurant_id and m.user_id = v_uid
  ) then
    raise exception 'ALREADY_MEMBER' using errcode = '23505';
  end if;

  insert into public.restaurant_members (restaurant_id, user_id, role)
  values (v_invite.restaurant_id, v_uid, v_invite.role);

  update public.restaurant_invites
     set accepted_at = now()
   where id = v_invite.id;

  return jsonb_build_object(
    'ok', true,
    'restaurant_id', v_invite.restaurant_id,
    'role', v_invite.role
  );
end;
$$;

create or replace function public.admin_grant_role(p_user uuid, p_role text, p_city uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
begin
  if v_actor is null or not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_role is null or p_role not in ('customer', 'admin', 'super_admin') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;

  if p_role = 'admin' and p_city is null then
    raise exception 'CITY_REQUIRED' using errcode = '22023';
  end if;

  if p_role <> 'admin' and p_city is not null then
    raise exception 'CITY_NOT_ALLOWED' using errcode = '22023';
  end if;

  if p_role = 'admin' and not exists (select 1 from public.cities c where c.id = p_city) then
    raise exception 'INVALID_CITY' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user) then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.user_platform_roles (user_id, role, city_id)
  values (p_user, p_role, p_city)
  on conflict do nothing;

  return jsonb_build_object('ok', true, 'role', p_role, 'city_id', p_city);
end;
$$;

create or replace function public.admin_set_blocked(p_user uuid, p_blocked boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
begin
  if v_actor is null or not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_user = v_actor then
    raise exception 'CANNOT_BLOCK_SELF' using errcode = '22023';
  end if;

  update public.profiles set is_blocked = p_blocked where id = p_user;

  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  update auth.users
     set banned_until = case
       when p_blocked then now() + interval '100 years'
       else null
     end
   where id = p_user;

  return jsonb_build_object('ok', true, 'is_blocked', p_blocked);
end;
$$;

revoke all on function public.accept_restaurant_invite(text) from public, anon;
revoke all on function public.admin_grant_role(uuid, text, uuid) from public, anon;
revoke all on function public.admin_set_blocked(uuid, boolean) from public, anon;
grant execute on function public.accept_restaurant_invite(text) to authenticated;
grant execute on function public.admin_grant_role(uuid, text, uuid) to authenticated;
grant execute on function public.admin_set_blocked(uuid, boolean) to authenticated;
