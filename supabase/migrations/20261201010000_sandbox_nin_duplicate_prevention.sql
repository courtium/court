begin;

-- This table must survive deletion of the account so that bans remain effective.
create table public.sandbox_nin_identities (
  nin_hash text primary key check (nin_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid unique references auth.users(id) on delete set null,
  banned_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.sandbox_nin_identities enable row level security;
revoke all on public.sandbox_nin_identities from public, anon, authenticated;

drop function public.save_sandbox_nin_verification(uuid, text, text, text, text);

create function public.save_sandbox_nin_verification(
  p_user_id uuid, p_first_name text, p_surname text, p_gender text, p_date_of_birth text,
  p_nin_hash text
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid;
  v_banned_at timestamptz;
begin
  if p_nin_hash is null or p_nin_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid identity fingerprint';
  end if;
  perform 1 from public.onboarding_profiles
   where user_id = p_user_id and first_name = p_first_name and surname = p_surname
     and gender = p_gender and date_of_birth::text = p_date_of_birth
   for update;
  if not found then return 'profile_changed'; end if;

  insert into public.sandbox_nin_identities (nin_hash, user_id)
    values (p_nin_hash, p_user_id) on conflict do nothing;
  select user_id, banned_at into v_owner, v_banned_at
    from public.sandbox_nin_identities where nin_hash = p_nin_hash for update;
  if not found then return 'duplicate'; end if;
  if v_banned_at is not null then return 'blocked'; end if;
  if v_owner is distinct from p_user_id then return 'duplicate'; end if;

  insert into public.sandbox_identity_verifications (user_id) values (p_user_id)
    on conflict (user_id) do nothing;
  return 'verified';
end;
$$;
revoke all on function public.save_sandbox_nin_verification(uuid, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.save_sandbox_nin_verification(uuid, text, text, text, text, text)
  to service_role;

create function public.ban_sandbox_verified_user(p_user_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_hash text;
begin
  select nin_hash into v_hash from public.sandbox_nin_identities
    where user_id = p_user_id for update;
  if not found then
    raise exception 'No sandbox identity fingerprint exists for this user';
  end if;
  update public.sandbox_nin_identities set banned_at = coalesce(banned_at, now())
    where nin_hash = v_hash;
  delete from public.sandbox_identity_verifications where user_id = p_user_id;
end;
$$;
revoke all on function public.ban_sandbox_verified_user(uuid) from public, anon, authenticated;
grant execute on function public.ban_sandbox_verified_user(uuid) to service_role;

commit;
