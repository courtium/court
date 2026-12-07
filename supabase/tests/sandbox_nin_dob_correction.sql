begin;

do $$
declare
  u uuid := gen_random_uuid();
  other_user uuid := gen_random_uuid();
  young_user uuid := gen_random_uuid();
  underage_hash text := repeat('a', 64);
  adult_hash text := repeat('b', 64);
  other_hash text := repeat('c', 64);
  retained_hash text := repeat('d', 64);
  today date := (now() at time zone 'Africa/Lagos')::date;
  outcome text;
  corrected text;
begin
  if has_table_privilege('authenticated', 'public.sandbox_nin_pending_corrections', 'select')
     or has_table_privilege('authenticated', 'public.sandbox_nin_age_restrictions', 'select')
     or has_function_privilege('authenticated', 'public.confirm_sandbox_nin_dob_correction(uuid)', 'execute') then
    raise exception 'Correction data or privileged function is exposed';
  end if;
  insert into auth.users (id, aud, role, email)
    values (u, 'authenticated', 'authenticated', u::text || '@example.test'),
      (other_user, 'authenticated', 'authenticated', other_user::text || '@example.test');
  insert into auth.users (id, aud, role, email)
    values (young_user, 'authenticated', 'authenticated', young_user::text || '@example.test');
  insert into public.onboarding_profiles (user_id, first_name, surname, gender, date_of_birth)
    values (u, 'John', 'Doe', 'male', '1990-01-01'),
      (other_user, 'John', 'Doe', 'male', '1990-01-01')
    on conflict (user_id) do update set first_name = excluded.first_name, surname = excluded.surname,
      gender = excluded.gender, date_of_birth = excluded.date_of_birth;
  insert into public.onboarding_profiles (user_id, first_name, surname, gender, date_of_birth)
    values (young_user, 'John', 'Doe', 'male', '1990-01-01')
    on conflict (user_id) do update set first_name = excluded.first_name, surname = excluded.surname,
      gender = excluded.gender, date_of_birth = excluded.date_of_birth;
  outcome := public.prepare_sandbox_nin_dob_correction(young_user, 'John', 'Doe', 'male', '1990-01-01', retained_hash, (today - interval '24 years')::date);
  if outcome <> 'age_blocked' then raise exception 'Age restriction was not created'; end if;
  delete from auth.users where id = young_user;
  outcome := public.save_sandbox_nin_verification(u, 'John', 'Doe', 'male', '1990-01-01', retained_hash);
  if outcome <> 'age_blocked' then raise exception 'Age restriction did not survive account deletion'; end if;

  outcome := public.prepare_sandbox_nin_dob_correction(u, 'John', 'Doe', 'male', '1990-01-01', underage_hash, (today - interval '24 years')::date);
  if outcome <> 'age_blocked' then raise exception 'Underage mismatch was not blocked: %', outcome; end if;
  outcome := public.save_sandbox_nin_verification(other_user, 'John', 'Doe', 'male', '1990-01-01', underage_hash);
  if outcome <> 'age_blocked' then raise exception 'Restriction did not block another account: %', outcome; end if;
  if exists (select 1 from public.sandbox_identity_verifications where user_id = u) then
    raise exception 'Underage identity was verified';
  end if;
  update public.sandbox_nin_age_restrictions set restricted_until = today where nin_hash = underage_hash;
  outcome := public.save_sandbox_nin_verification(other_user, 'John', 'Doe', 'male', '1990-01-01', underage_hash);
  if outcome <> 'verified' then raise exception 'Restriction did not expire: %', outcome; end if;

  outcome := public.prepare_sandbox_nin_dob_correction(u, 'John', 'Doe', 'male', '1990-01-01', adult_hash, '1988-03-04');
  if outcome <> 'correction_required' then raise exception 'Adult correction was not staged: %', outcome; end if;
  if exists (select 1 from public.sandbox_identity_verifications where user_id = u)
     or (select date_of_birth from public.onboarding_profiles where user_id = u) <> '1990-01-01'::date then
    raise exception 'Profile changed before confirmation';
  end if;
  select c.outcome, c.corrected_dob into outcome, corrected from public.confirm_sandbox_nin_dob_correction(u) c;
  if outcome <> 'verified' or corrected <> '1988-03-04'
     or (select date_of_birth from public.onboarding_profiles where user_id = u) <> '1988-03-04'::date then
    raise exception 'Correction confirmation failed: %, %', outcome, corrected;
  end if;
  if not exists (select 1 from public.sandbox_identity_verifications where user_id = u)
     or exists (select 1 from public.sandbox_nin_pending_corrections where user_id = u) then
    raise exception 'Correction was not finalized atomically';
  end if;

  delete from public.sandbox_identity_verifications where user_id = u;
  outcome := public.prepare_sandbox_nin_dob_correction(u, 'John', 'Doe', 'male', '1988-03-04', adult_hash, '1987-01-01');
  update public.sandbox_nin_pending_corrections set expires_at = now() - interval '1 minute' where user_id = u;
  select c.outcome into outcome from public.confirm_sandbox_nin_dob_correction(u) c;
  if outcome <> 'expired' then raise exception 'Expired confirmation was accepted'; end if;

  outcome := public.prepare_sandbox_nin_dob_correction(u, 'John', 'Doe', 'male', '1988-03-04', adult_hash, '1987-01-01');
  update public.onboarding_profiles set surname = 'Changed' where user_id = u;
  select c.outcome into outcome from public.confirm_sandbox_nin_dob_correction(u) c;
  if outcome <> 'profile_changed' then raise exception 'Changed profile was accepted'; end if;
  if (select date_of_birth from public.onboarding_profiles where user_id = u) <> '1988-03-04'::date then
    raise exception 'Changed profile was overwritten';
  end if;
  outcome := public.prepare_sandbox_nin_dob_correction(other_user, 'John', 'Doe', 'male', '1990-01-01', adult_hash, (today - interval '24 years')::date);
  if outcome <> 'duplicate' then raise exception 'Existing identity was not protected from age blocking'; end if;

  outcome := public.prepare_sandbox_nin_dob_correction(u, 'John', 'Changed', 'male', '1988-03-04', other_hash, (today - interval '24 years')::date);
  if outcome <> 'duplicate' then raise exception 'Another identity for one user was accepted'; end if;

  delete from auth.users where id = other_user;
  outcome := public.save_sandbox_nin_verification(u, 'John', 'Changed', 'male', '1988-03-04', underage_hash);
  if outcome <> 'duplicate' then raise exception 'Identity did not remain reserved after account deletion'; end if;
end;
$$;
rollback;
