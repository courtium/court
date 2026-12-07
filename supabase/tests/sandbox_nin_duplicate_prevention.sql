begin;

do $$
declare
  first_user uuid := gen_random_uuid();
  second_user uuid := gen_random_uuid();
  deleted_user uuid := gen_random_uuid();
  fingerprint text := repeat('a', 64);
  outcome text;
begin
  if has_table_privilege('authenticated', 'public.sandbox_nin_identities', 'select')
     or has_function_privilege('authenticated', 'public.ban_sandbox_verified_user(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.save_sandbox_nin_verification(uuid,text,text,text,text,text)', 'execute') then
    raise exception 'Identity fingerprints or privileged functions are exposed';
  end if;

  insert into auth.users (id, aud, role, email)
    values (first_user, 'authenticated', 'authenticated', first_user::text || '@example.test'),
           (second_user, 'authenticated', 'authenticated', second_user::text || '@example.test'),
           (deleted_user, 'authenticated', 'authenticated', deleted_user::text || '@example.test');
  insert into public.onboarding_profiles (user_id, first_name, surname, gender, date_of_birth)
    values (first_user, 'John', 'Doe', 'male', '1990-01-01'),
           (second_user, 'John', 'Doe', 'male', '1990-01-01'),
           (deleted_user, 'John', 'Doe', 'male', '1990-01-01')
    on conflict (user_id) do update set first_name = excluded.first_name, surname = excluded.surname,
      gender = excluded.gender, date_of_birth = excluded.date_of_birth;

  select public.save_sandbox_nin_verification(first_user, 'John', 'Doe', 'male', '1990-01-01', fingerprint) into outcome;
  if outcome <> 'verified' then raise exception 'First verification failed: %', outcome; end if;
  select public.save_sandbox_nin_verification(first_user, 'John', 'Doe', 'male', '1990-01-01', fingerprint) into outcome;
  if outcome <> 'verified' then raise exception 'Repeated verification failed: %', outcome; end if;
  select public.save_sandbox_nin_verification(second_user, 'John', 'Doe', 'male', '1990-01-01', fingerprint) into outcome;
  if outcome <> 'duplicate' then raise exception 'Duplicate was not rejected: %', outcome; end if;
  select public.save_sandbox_nin_verification(first_user, 'John', 'Doe', 'male', '1990-01-01', repeat('b', 64)) into outcome;
  if outcome <> 'duplicate' then raise exception 'Second identity for one user was not rejected: %', outcome; end if;
  select public.save_sandbox_nin_verification(second_user, 'Wrong', 'Doe', 'male', '1990-01-01', repeat('b', 64)) into outcome;
  if outcome <> 'profile_changed' then raise exception 'Changed profile was not rejected: %', outcome; end if;
  if exists (select 1 from public.sandbox_nin_identities where nin_hash = repeat('b', 64)) then
    raise exception 'A rejected verification persisted a fingerprint';
  end if;

  select public.save_sandbox_nin_verification(deleted_user, 'John', 'Doe', 'male', '1990-01-01', repeat('c', 64)) into outcome;
  if outcome <> 'verified' then raise exception 'Verification failed: %', outcome; end if;
  delete from auth.users where id = deleted_user;
  select public.save_sandbox_nin_verification(second_user, 'John', 'Doe', 'male', '1990-01-01', repeat('c', 64)) into outcome;
  if outcome <> 'duplicate' then raise exception 'Duplicate identity did not survive account deletion: %', outcome; end if;

  perform public.ban_sandbox_verified_user(first_user);
  if exists (select 1 from public.sandbox_identity_verifications where user_id = first_user) then
    raise exception 'Ban did not revoke verification';
  end if;
  select public.save_sandbox_nin_verification(first_user, 'John', 'Doe', 'male', '1990-01-01', fingerprint) into outcome;
  if outcome <> 'blocked' then raise exception 'Banned account could reverify: %', outcome; end if;
  delete from auth.users where id = first_user;
  select public.save_sandbox_nin_verification(second_user, 'John', 'Doe', 'male', '1990-01-01', fingerprint) into outcome;
  if outcome <> 'blocked' then raise exception 'Ban did not survive account deletion: %', outcome; end if;
end;
$$;

rollback;
