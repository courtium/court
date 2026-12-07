begin;

do $$
declare
  u public.onboarding_profiles%rowtype;
  c public.onboarding_profiles%rowtype;
  breakdown jsonb;
begin
  u.religion := 'Christianity';
  u.partner_religion_preference := 'Yes';
  u.preferred_partner_religion := 'Islam';
  c.religion := 'Islam';
  select score_breakdown into breakdown from public.calculate_questionnaire_fit_score(u, c);
  if (breakdown ->> 'religion')::integer <> 0
     or (breakdown ->> 'religion_preference')::integer <> 10 then
    raise exception 'Religion and preferred religion must be scored independently: %', breakdown;
  end if;

  select score_breakdown into breakdown from public.calculate_questionnaire_fit_score(c, u);
  if (breakdown ->> 'religion_preference')::integer <> 0 then
    raise exception 'A candidate preference must not be used as the user preference';
  end if;
  u.partner_religion_preference := 'No';
  select score_breakdown into breakdown from public.calculate_questionnaire_fit_score(u, c);
  if (breakdown ->> 'religion_preference')::integer <> 0 then
    raise exception 'A hidden, stale religion preference must not earn points';
  end if;
end;
$$;

rollback;
