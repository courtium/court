begin;
do $$
declare u1 uuid := gen_random_uuid(); u2 uuid := gen_random_uuid(); n1 bigint; n2 bigint; i integer;
begin
  if has_table_privilege('authenticated', 'public.referral_ids', 'select')
    or has_function_privilege('authenticated', 'public.reserve_referral_invite(uuid)', 'execute') then
    raise exception 'Referral data or rate-limit function is exposed';
  end if;
  insert into auth.users (id, aud, role, email)
    values (u1, 'authenticated', 'authenticated', u1::text || '@example.test'),
      (u2, 'authenticated', 'authenticated', u2::text || '@example.test');
  select referral_number into n1 from public.referral_ids where user_id = u1;
  select referral_number into n2 from public.referral_ids where user_id = u2;
  if n1 is null or n2 <> n1 + 1 then raise exception 'Referral IDs not assigned sequentially'; end if;
  for i in 1..5 loop
    if not public.reserve_referral_invite(u1) then raise exception 'Allowed invite was rejected'; end if;
  end loop;
  if public.reserve_referral_invite(u1) then raise exception 'Rate limit was not enforced'; end if;
  update public.referral_invite_limits set window_started_at = now() - interval '1 hour' where user_id = u1;
  if not public.reserve_referral_invite(u1) then raise exception 'Rate limit did not reset'; end if;
end;
$$;
rollback;
