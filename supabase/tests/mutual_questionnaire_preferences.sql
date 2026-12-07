begin;

do $$
declare
  u public.onboarding_profiles%rowtype;
  c public.onboarding_profiles%rowtype;
  today date := (now() at time zone 'Africa/Lagos')::date;
  breakdown jsonb;
begin
  if not public.matches_preferred_age('27-32', (today - interval '27 years')::date)
     or not public.matches_preferred_age('27-32', (today - interval '32 years')::date)
     or public.matches_preferred_age('27-32', (today - interval '33 years')::date)
     or not public.matches_preferred_age('33-38', (today - interval '38 years')::date)
     or not public.matches_preferred_age('38+', (today - interval '38 years')::date)
     or public.matches_preferred_age('38+', (today - interval '37 years')::date)
     or public.matches_preferred_age('27-32', null)
     or public.matches_preferred_age('unknown', (today - interval '30 years')::date)
     or not public.matches_preferred_age('I am indifferent', null) then
    raise exception 'Age range boundaries or unknown data are incorrect';
  end if;

  u.preferred_partner_age_range := '27-32';
  c.date_of_birth := (today - interval '30 years')::date;
  u.additional_answers := '{"partnerChildren":"No","moreChildren":"Yes","bodySizeNeckToWaist":"Medium","bodySizeWaistToAnkle":"Small","emotionalAvailability":"No"}';
  c.additional_answers := '{"partnerChildren":"No","childrenCount":"2","moreChildren":"Yes","bodySizeNeckToWaist":"Medium","bodySizeWaistToAnkle":"Large","emotionalAvailability":"No"}';
  select score_breakdown into breakdown from public.calculate_questionnaire_fit_score(u, c);
  if (breakdown ->> 'preferred_age')::integer <> 5
     or (breakdown ->> 'partner_children')::integer <> 5
     or (breakdown ->> 'more_children')::integer <> 5
     or (breakdown ->> 'body_size_neck_to_waist')::integer <> 5
     or (breakdown ->> 'body_size_waist_to_ankle')::integer <> 0
     or (breakdown ->> 'emotional_availability')::integer <> 10 then
    raise exception 'Question responses should match with their allocated points: %', breakdown;
  end if;
end;
$$;

rollback;
