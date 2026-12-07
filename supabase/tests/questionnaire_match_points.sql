begin;

do $$
declare
  u public.onboarding_profiles%rowtype;
  c public.onboarding_profiles%rowtype;
  score smallint;
  breakdown jsonb;
  today date := (now() at time zone 'Africa/Lagos')::date;
begin
  u.religion := 'Christianity';
  u.partner_religion_preference := 'Yes';
  u.preferred_partner_religion := 'Christianity';
  u.preferred_partner_age_range := '27-32';
  u.date_of_birth := (today - interval '30 years')::date;
  u.additional_answers := '{
    "partnerChildren":"No", "moreChildren":"Yes",
    "bodySizeNeckToWaist":"Medium", "bodySizeWaistToAnkle":"Medium",
    "bodyTypePreference":"Yes", "preferredBodySizeNeckToWaist":"Medium",
    "preferredBodySizeWaistToAnkle":"Medium", "height":"170cm+",
    "heightPreference":"Yes", "preferredPartnerHeight":"170cm+",
    "emotionalAvailability":"Yes", "manFinancialResponsibility":"provider",
    "financialResponsibilityPreference":"ideal", "splitBills":"Yes"
  }'::jsonb;
  c := u;

  select fit_score, score_breakdown into score, breakdown
    from public.calculate_questionnaire_fit_score(u, c);
  if score <> 100 or breakdown <> '{
    "religion":10, "religion_preference":10, "preferred_age":5,
    "partner_children":5, "more_children":5, "body_size_neck_to_waist":5,
    "body_size_waist_to_ankle":5, "preferred_body_size_neck_to_waist":10,
    "preferred_body_size_waist_to_ankle":10, "preferred_height":10,
    "emotional_availability":10, "man_financial_responsibility":5,
    "financial_responsibility_preference":5, "split_bills":5
  }'::jsonb then
    raise exception 'Matching responses should total exactly 100 points: %, %', score, breakdown;
  end if;

  c.religion := 'Islam';
  c.date_of_birth := (today - interval '40 years')::date;
  c.additional_answers := '{
    "partnerChildren":"Yes", "moreChildren":"No",
    "bodySizeNeckToWaist":"Small", "bodySizeWaistToAnkle":"Large",
    "height":"Below 150cm", "emotionalAvailability":"No",
    "manFinancialResponsibility":"other",
    "financialResponsibilityPreference":"other", "splitBills":"No"
  }'::jsonb;
  select fit_score, score_breakdown into score, breakdown
    from public.calculate_questionnaire_fit_score(u, c);
  if score <> 0 or exists (select 1 from jsonb_each_text(breakdown) where value::integer <> 0) then
    raise exception 'Mismatching responses should total 0: %, %', score, breakdown;
  end if;

  c := u;
  u.partner_religion_preference := 'No';
  u.additional_answers := u.additional_answers || '{"bodyTypePreference":"I’m Indifferent","heightPreference":"No"}'::jsonb;
  select fit_score, score_breakdown into score, breakdown
    from public.calculate_questionnaire_fit_score(u, c);
  if score <> 60 or (breakdown ->> 'religion_preference')::integer <> 0
     or (breakdown ->> 'preferred_body_size_neck_to_waist')::integer <> 0
     or (breakdown ->> 'preferred_body_size_waist_to_ankle')::integer <> 0
     or (breakdown ->> 'preferred_height')::integer <> 0 then
    raise exception 'Hidden preference answers must not earn points: %, %', score, breakdown;
  end if;

  u.additional_answers := '{}'::jsonb;
  c.additional_answers := '{}'::jsonb;
  u.religion := null;
  c.religion := null;
  u.preferred_partner_age_range := null;
  select fit_score into score from public.calculate_questionnaire_fit_score(u, c);
  if score <> 0 then
    raise exception 'Missing responses must not match each other: %', score;
  end if;
end;
$$;

rollback;
