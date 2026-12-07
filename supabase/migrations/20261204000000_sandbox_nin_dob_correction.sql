begin;

create table public.sandbox_nin_age_restrictions (
  nin_hash text primary key check (nin_hash ~ '^[0-9a-f]{64}$'),
  restricted_until date not null
);
alter table public.sandbox_nin_age_restrictions enable row level security;
revoke all on public.sandbox_nin_age_restrictions from public, anon, authenticated;

create table public.sandbox_nin_pending_corrections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nin_hash text not null check (nin_hash ~ '^[0-9a-f]{64}$'),
  first_name text not null,
  surname text not null,
  gender text not null,
  profile_dob text not null,
  provider_dob date not null,
  expires_at timestamptz not null default now() + interval '15 minutes'
);
alter table public.sandbox_nin_pending_corrections enable row level security;
revoke all on public.sandbox_nin_pending_corrections from public, anon, authenticated;

create or replace function public.save_sandbox_nin_verification(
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
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_nin_hash, 0));
  if exists (select 1 from public.sandbox_nin_age_restrictions
             where nin_hash = p_nin_hash and restricted_until > (now() at time zone 'Africa/Lagos')::date) then
    return 'age_blocked';
  end if;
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

create function public.prepare_sandbox_nin_dob_correction(
  p_user_id uuid, p_first_name text, p_surname text, p_gender text,
  p_profile_dob text, p_nin_hash text, p_provider_dob date
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  v_owner uuid;
  v_banned_at timestamptz;
  v_until date;
begin
  if p_nin_hash is null or p_nin_hash !~ '^[0-9a-f]{64}$' or p_provider_dob is null
     or p_provider_dob::text = p_profile_dob then
    raise exception 'Invalid correction request';
  end if;
  perform 1 from public.onboarding_profiles
    where user_id = p_user_id and first_name = p_first_name and surname = p_surname
      and gender = p_gender and date_of_birth::text = p_profile_dob
    for update;
  if not found then return 'profile_changed'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_nin_hash, 0));
  select user_id, banned_at into v_owner, v_banned_at
    from public.sandbox_nin_identities where nin_hash = p_nin_hash for update;
  if found and v_banned_at is not null then return 'blocked'; end if;
  if found and v_owner is distinct from p_user_id then return 'duplicate'; end if;
  if exists (select 1 from public.sandbox_nin_identities where user_id = p_user_id and nin_hash <> p_nin_hash) then
    return 'duplicate';
  end if;
  if exists (select 1 from public.sandbox_nin_age_restrictions
             where nin_hash = p_nin_hash and restricted_until > (now() at time zone 'Africa/Lagos')::date) then
    return 'age_blocked';
  end if;
  v_until := (p_provider_dob + interval '25 years'
    + case when pg_catalog.to_char(p_provider_dob, 'MM-DD') = '02-29'
           then interval '1 day' else interval '0 days' end)::date;
  if v_until > (now() at time zone 'Africa/Lagos')::date then
    insert into public.sandbox_nin_age_restrictions (nin_hash, restricted_until)
      values (p_nin_hash, v_until)
      on conflict (nin_hash) do update set restricted_until = greatest(sandbox_nin_age_restrictions.restricted_until, excluded.restricted_until);
    delete from public.sandbox_nin_pending_corrections where user_id = p_user_id;
    return 'age_blocked';
  end if;
  insert into public.sandbox_nin_pending_corrections
    (user_id, nin_hash, first_name, surname, gender, profile_dob, provider_dob, expires_at)
    values (p_user_id, p_nin_hash, p_first_name, p_surname, p_gender, p_profile_dob, p_provider_dob, now() + interval '15 minutes')
    on conflict (user_id) do update set nin_hash = excluded.nin_hash, first_name = excluded.first_name,
      surname = excluded.surname, gender = excluded.gender, profile_dob = excluded.profile_dob,
      provider_dob = excluded.provider_dob, expires_at = excluded.expires_at;
  return 'correction_required';
end;
$$;

create function public.confirm_sandbox_nin_dob_correction(p_user_id uuid)
returns table (outcome text, corrected_dob text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_pending public.sandbox_nin_pending_corrections%rowtype;
  v_result text;
begin
  select * into v_pending from public.sandbox_nin_pending_corrections where user_id = p_user_id for update;
  if not found or v_pending.expires_at <= now() then
    delete from public.sandbox_nin_pending_corrections where user_id = p_user_id;
    return query select 'expired'::text, null::text;
    return;
  end if;
  if exists (select 1 from public.sandbox_identity_verifications where user_id = p_user_id) then
    delete from public.sandbox_nin_pending_corrections where user_id = p_user_id;
    return query select 'profile_changed'::text, null::text;
    return;
  end if;
  v_result := public.save_sandbox_nin_verification(
    p_user_id, v_pending.first_name, v_pending.surname, v_pending.gender,
    v_pending.profile_dob, v_pending.nin_hash
  );
  if v_result <> 'verified' then
    delete from public.sandbox_nin_pending_corrections where user_id = p_user_id;
    return query select v_result, null::text;
    return;
  end if;
  update public.onboarding_profiles set date_of_birth = v_pending.provider_dob where user_id = p_user_id;
  delete from public.sandbox_nin_pending_corrections where user_id = p_user_id;
  return query select 'verified'::text, v_pending.provider_dob::text;
end;
$$;

revoke all on function public.prepare_sandbox_nin_dob_correction(uuid,text,text,text,text,text,date),
  public.confirm_sandbox_nin_dob_correction(uuid) from public, anon, authenticated;
grant execute on function public.prepare_sandbox_nin_dob_correction(uuid,text,text,text,text,text,date),
  public.confirm_sandbox_nin_dob_correction(uuid) to service_role;

commit;
