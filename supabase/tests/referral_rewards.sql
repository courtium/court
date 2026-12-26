begin;
do $$
declare
  referrer uuid := gen_random_uuid();
  premium_referrer uuid := gen_random_uuid();
  member uuid;
  members uuid[] := '{}';
  premium_members uuid[] := '{}';
  code text;
  premium_code text;
  summary record;
  cycle_time timestamptz;
  i integer;
begin
  if has_table_privilege('authenticated', 'public.referral_signups', 'select')
     or has_function_privilege('anon', 'public.get_my_sandbox_referral_rewards()', 'execute') then
    raise exception 'Referral attribution or rewards exposed';
  end if;
  if public.referral_reward_cycle('2026-01-29 22:59:59+00') <> '2026-01-01'::date
     or public.referral_reward_cycle('2026-01-29 23:00:00+00') <> '2026-02-01'::date
     or public.referral_reward_cycle('2026-02-28 12:00:00+00') <> '2026-02-01'::date
     or public.referral_reward_cycle('2028-02-29 12:00:00+00') <> '2028-02-01'::date
     or public.referral_reward_cycle('2026-12-31 12:00:00+00') <> '2027-01-01'::date then
    raise exception 'Monthly cycle boundary incorrect';
  end if;
  insert into auth.users (id, aud, role, email)
    values (referrer, 'authenticated', 'authenticated', referrer::text || '@example.test'),
      (premium_referrer, 'authenticated', 'authenticated', premium_referrer::text || '@example.test');
  select lpad(referral_number::text, greatest(3, length(referral_number::text)), '0')
    into code from public.referral_ids where user_id = referrer;
  select lpad(referral_number::text, greatest(3, length(referral_number::text)), '0')
    into premium_code from public.referral_ids where user_id = premium_referrer;
  cycle_time := (public.referral_reward_cycle(now())::timestamp + interval '12 hours') at time zone 'Africa/Lagos';
  for i in 1..18 loop
    member := gen_random_uuid();
    premium_members := array_append(premium_members, member);
    insert into auth.users (id, aud, role, email, raw_user_meta_data)
      values (member, 'authenticated', 'authenticated', member::text || '@example.test',
        jsonb_build_object('referral_id', premium_code));
    if i <= 12 then
      member := gen_random_uuid();
      members := array_append(members, member);
      insert into auth.users (id, aud, role, email, raw_user_meta_data)
        values (member, 'authenticated', 'authenticated', member::text || '@example.test',
          jsonb_build_object('referral_id', code));
    end if;
  end loop;
  perform set_config('request.jwt.claim.sub', referrer::text, true);
  select * into summary from public.get_my_sandbox_referral_rewards();
  if summary.invited_users <> 12 or summary.verified_users <> 0 or summary.level_unlocked <> 1 or summary.reward_naira <> 0 then
    raise exception 'Signup counts or default level wrong: %', row_to_json(summary);
  end if;
  for i in 1..12 loop
    insert into public.sandbox_identity_verifications (user_id, verified_at) values (members[i], cycle_time);
    insert into public.paystack_test_payments (reference, user_id, plan_name, amount_kobo, billing_email, status, paid_at)
      values (
        gen_random_uuid(), members[i],
        case when i = 1 then 'Diaspora Plan' else 'Exclusive Plan' end,
        case when i = 1 then 3000000 else 2000000 end,
        'test@example.test', 'success', cycle_time
      );
    if i in (3, 6, 9, 12) then
      select * into summary from public.get_my_sandbox_referral_rewards();
      if summary.exclusive_count <> i
         or summary.level_unlocked <> (case i when 3 then 2 when 6 then 3 else 4 end)
         or summary.reward_naira <> (case i when 3 then 20000 when 6 then 40000 when 9 then 60000 else 80000 end) then
        raise exception 'Exclusive threshold % wrong: %', i, row_to_json(summary);
      end if;
    end if;
  end loop;
  perform set_config('request.jwt.claim.sub', premium_referrer::text, true);
  for i in 1..18 loop
    insert into public.sandbox_identity_verifications (user_id, verified_at) values (premium_members[i], cycle_time);
    insert into public.paystack_test_payments (reference, user_id, plan_name, amount_kobo, billing_email, status, paid_at)
      values (gen_random_uuid(), premium_members[i], 'Premium Plan', 1000000, 'test@example.test', 'success', cycle_time);
    if i in (6, 12, 18) then
      select * into summary from public.get_my_sandbox_referral_rewards();
      if summary.level_unlocked <> (case i when 6 then 2 when 12 then 3 else 4 end)
         or summary.reward_naira <> (case i when 6 then 20000 when 12 then 40000 else 60000 end) then
        raise exception 'Premium threshold % wrong: %', i, row_to_json(summary);
      end if;
    end if;
  end loop;
  delete from public.sandbox_identity_verifications where user_id = premium_members[1];
  select * into summary from public.get_my_sandbox_referral_rewards();
  if summary.verified_users <> 17 or summary.level_unlocked <> 3 then
    raise exception 'Revoked verification still counted';
  end if;
  perform set_config('request.jwt.claim.sub', referrer::text, true);
  select * into summary from public.get_my_sandbox_referral_rewards();
  if summary.invited_users <> 12 then raise exception 'Other account referrals were exposed'; end if;
end;
$$;
do $$
declare
  referrer uuid := gen_random_uuid();
  member uuid;
  members uuid[] := '{}';
  code text;
  summary record;
  cycle_time timestamptz;
  i integer;
begin
  insert into auth.users (id, email) values (referrer, referrer::text || '@example.test');
  select lpad(referral_number::text, greatest(3, length(referral_number::text)), '0')
    into code from public.referral_ids where user_id = referrer;
  cycle_time := (public.referral_reward_cycle(now())::timestamp + interval '12 hours') at time zone 'Africa/Lagos';
  for i in 1..5 loop
    member := gen_random_uuid();
    members := array_append(members, member);
    insert into auth.users (id, email, raw_user_meta_data)
      values (member, member::text || '@example.test', jsonb_build_object('referral_id', code));
    insert into public.sandbox_identity_verifications (user_id, verified_at)
      values (member, cycle_time);
  end loop;
  insert into auth.users (id, email, raw_user_meta_data)
    values (gen_random_uuid(), 'invalid@example.test', '{"referral_id":"not-a-code"}'),
      (gen_random_uuid(), 'unknown@example.test', '{"referral_id":"9999999999999999999"}');
  insert into public.paystack_test_payments (reference, user_id, plan_name, amount_kobo, billing_email, status, paid_at)
    values
      (gen_random_uuid(), members[1], 'Exclusive Plan', 2000000, 'test@example.test', 'success', cycle_time - interval '1 month'),
      (gen_random_uuid(), members[1], 'Exclusive Plan', 2000000, 'test@example.test', 'success', cycle_time),
      (gen_random_uuid(), members[2], 'Exclusive Plan', 1999999, 'test@example.test', 'success', cycle_time),
      (gen_random_uuid(), members[3], 'Exclusive Plan', 2000000, 'test@example.test', 'pending', null),
      (gen_random_uuid(), members[4], 'Exclusive Plan', 2000000, 'test@example.test', 'failed', null),
      (gen_random_uuid(), members[5], 'Premium Plan', 1000000, 'test@example.test', 'success', cycle_time);
  perform set_config('request.jwt.claim.sub', referrer::text, true);
  select * into summary from public.get_my_sandbox_referral_rewards();
  if summary.invited_users <> 5 or summary.verified_users <> 5 or summary.exclusive_count <> 1
     or summary.premium_count <> 1 or summary.level_unlocked <> 1 or summary.reward_naira <> 0 then
    raise exception 'Payment qualification, deduplication, or attribution incorrect: %', row_to_json(summary);
  end if;
  update public.sandbox_identity_verifications set verified_at = cycle_time - interval '1 month'
    where user_id = members[1];
  select * into summary from public.get_my_sandbox_referral_rewards();
  if summary.exclusive_count <> 0 then
    raise exception 'A later payment counted after earlier qualification: %', row_to_json(summary);
  end if;
end;
$$;
rollback;
