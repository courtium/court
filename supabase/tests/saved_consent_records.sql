begin;

do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  consent_a bigint;
  consent_duplicate bigint;
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data)
    values (user_a, 'authenticated', 'authenticated', user_a::text || '@example.test',
      jsonb_build_object(
        'terms_privacy_confirmed', true,
        'terms_privacy_document_version', '2026-12-12.1',
        'terms_privacy_notice_version', '2026-12-12.1'
      )),
      (user_b, 'authenticated', 'authenticated', user_b::text || '@example.test',
      '{"terms_privacy_confirmed":false}'::jsonb);

  if (select count(*) from public.consent_records where user_id = user_a and consent_type = 'terms_privacy') <> 1
     or (select count(*) from public.consent_records where user_id = user_b) <> 0 then
    raise exception 'Terms consent trigger did not save the expected records';
  end if;

  consent_a := public.record_consent(
    user_a, 'nin_verification', '2026-12-12.1', '2026-12-12.1',
    'recommendation_verification', '{"age_confirmed":true}'::jsonb
  );
  consent_duplicate := public.record_consent(
    user_a, 'nin_verification', '2026-12-12.1', '2026-12-12.1',
    'recommendation_verification', '{"age_confirmed":true}'::jsonb
  );
  if consent_a <> consent_duplicate then raise exception 'Consent deduplication returned different records'; end if;
  if (select count(*) from public.consent_records
      where user_id = user_a and consent_type = 'nin_verification') <> 1
     or (select metadata ->> 'age_confirmed'
         from public.consent_records
         where user_id = user_a and consent_type = 'nin_verification') <> 'true' then
    raise exception 'NIN consent was not saved or missing metadata';
  end if;

  begin
    perform public.record_consent(
      user_a, 'invalid_type', '2026-12-12.1', '2026-12-12.1',
      'onboarding', '{}'::jsonb
    );
    raise exception 'Invalid consent unexpectedly accepted';
  exception when raise_exception then
    if sqlerrm <> 'Invalid consent record' then raise; end if;
  end;

  perform set_config('request.jwt.claim.sub', user_a::text, true);
  if has_table_privilege('authenticated', 'public.consent_records', 'insert')
     or has_table_privilege('authenticated', 'public.consent_records', 'update')
     or has_table_privilege('authenticated', 'public.consent_records', 'delete') then
    raise exception 'Consent records are writable outside the backend';
  end if;
  if has_function_privilege('anon', 'public.record_consent(uuid,text,text,text,text,jsonb)', 'execute')
     or has_function_privilege('authenticated', 'public.record_consent(uuid,text,text,text,text,jsonb)', 'execute') then
    raise exception 'Consent recording function is exposed to clients';
  end if;
  if (select count(*) from public.consent_records where user_id = user_a) <> 2 then
    raise exception 'Signed-in user cannot read a private consent record';
  end if;
end;
$$;

rollback;
