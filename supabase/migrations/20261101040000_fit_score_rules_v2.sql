-- Fit score rules v2. Raw points total 110 and are scaled to 100.
-- Candidate-scored: religion, body size (x2), height, emotional availability.
-- Searcher-scored: all preference questions, age range, children, more kids.
-- Answer-only items award points for answering; they do not compare users.
-- The only comparison against the candidate is the religion preference (+5).

create or replace function public.calculate_questionnaire_fit_score(
  p_user_profile public.onboarding_profiles,
  p_candidate_profile public.onboarding_profiles
)
returns table (
  fit_score smallint,
  score_breakdown jsonb
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user_answers jsonb := coalesce(p_user_profile.additional_answers, '{}'::jsonb);
  v_candidate_answers jsonb := coalesce(p_candidate_profile.additional_answers, '{}'::jsonb);
  v_religion numeric := 0;
  v_religion_preference numeric := 0;
  v_preferred_age numeric := 0;
  v_partner_children numeric := 0;
  v_more_children numeric := 0;
  v_body_size numeric := 0;
  v_body_type_preference numeric := 0;
  v_height numeric := 0;
  v_height_preference numeric := 0;
  v_emotional_availability numeric := 0;
  v_raw_total numeric;
begin
  -- Q3: candidate's religion, any answer
  if nullif(btrim(coalesce(p_candidate_profile.religion, '')), '') is not null then
    v_religion := 10;
  end if;

  -- Q4-Q5: searcher's religion preference, +5 only when the candidate matches
  if p_user_profile.partner_religion_preference in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_religion_preference := 10;
  elsif p_user_profile.partner_religion_preference = 'Yes' then
    v_religion_preference := 5;
    if nullif(btrim(coalesce(p_user_profile.preferred_partner_religion, '')), '') is not null
       and p_user_profile.preferred_partner_religion = p_candidate_profile.religion then
      v_religion_preference := v_religion_preference + 5;
    end if;
  end if;

  -- Q6: searcher's age range, any answer
  if nullif(btrim(coalesce(p_user_profile.preferred_partner_age_range, '')), '') is not null then
    v_preferred_age := 10;
  end if;

  -- Q8-Q9: searcher's answers, no comparison with the candidate's children
  if v_user_answers ->> 'partnerChildren' = 'No' then
    v_partner_children := 10;
  elsif v_user_answers ->> 'partnerChildren' in ('Yes', 'Depending on how many') then
    v_partner_children := 5;
    if nullif(btrim(coalesce(v_user_answers ->> 'partnerChildrenMaximum', '')), '') is not null then
      v_partner_children := v_partner_children + 5;
    end if;
  end if;

  -- Q10: searcher's answer, any option
  if nullif(btrim(coalesce(v_user_answers ->> 'moreChildren', '')), '') is not null then
    v_more_children := 10;
  end if;

  -- Q11-Q12: candidate's body size answers
  if nullif(btrim(coalesce(v_candidate_answers ->> 'bodySizeNeckToWaist', '')), '') is not null then
    v_body_size := v_body_size + 10;
  end if;
  if nullif(btrim(coalesce(v_candidate_answers ->> 'bodySizeWaistToAnkle', '')), '') is not null then
    v_body_size := v_body_size + 10;
  end if;

  -- Q13-Q15: searcher's body type preference, answer-only follow-ups
  if v_user_answers ->> 'bodyTypePreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_body_type_preference := 10;
  elsif v_user_answers ->> 'bodyTypePreference' = 'Yes' then
    v_body_type_preference := 5;
    if nullif(btrim(coalesce(v_user_answers ->> 'preferredBodySizeNeckToWaist', '')), '') is not null then
      v_body_type_preference := v_body_type_preference + 2;
    end if;
    if nullif(btrim(coalesce(v_user_answers ->> 'preferredBodySizeWaistToAnkle', '')), '') is not null then
      v_body_type_preference := v_body_type_preference + 3;
    end if;
  end if;

  -- Q16: candidate's height, any answer
  if nullif(btrim(coalesce(v_candidate_answers ->> 'height', '')), '') is not null then
    v_height := 10;
  end if;

  -- Q17-Q18: searcher's height preference; No/Indifferent earns 0
  if v_user_answers ->> 'heightPreference' = 'Yes' then
    v_height_preference := 5;
    if nullif(btrim(coalesce(v_user_answers ->> 'preferredPartnerHeight', '')), '') is not null then
      v_height_preference := v_height_preference + 5;
    end if;
  end if;

  -- Q25: candidate's emotional availability
  v_emotional_availability := case v_candidate_answers ->> 'emotionalAvailability'
    when 'Yes' then 10
    when 'I can try to' then 5
    else 0
  end;

  v_raw_total :=
    v_religion +
    v_religion_preference +
    v_preferred_age +
    v_partner_children +
    v_more_children +
    v_body_size +
    v_body_type_preference +
    v_height +
    v_height_preference +
    v_emotional_availability;

  return query
  select
    round(v_raw_total * 100 / 110)::smallint,
    jsonb_build_object(
      'religion', round(v_religion * 100 / 110, 2),
      'religion_preference', round(v_religion_preference * 100 / 110, 2),
      'preferred_age', round(v_preferred_age * 100 / 110, 2),
      'partner_children', round(v_partner_children * 100 / 110, 2),
      'more_children', round(v_more_children * 100 / 110, 2),
      'body_size', round(v_body_size * 100 / 110, 2),
      'body_type_preference', round(v_body_type_preference * 100 / 110, 2),
      'height', round(v_height * 100 / 110, 2),
      'height_preference', round(v_height_preference * 100 / 110, 2),
      'emotional_availability', round(v_emotional_availability * 100 / 110, 2)
    );
end;
$$;

revoke all on function public.calculate_questionnaire_fit_score(
  public.onboarding_profiles, public.onboarding_profiles
) from public, anon, authenticated;

-- Recalculate every stored score with the new rules.
do $$
declare
  v_user_id uuid;
begin
  for v_user_id in
    select user_id
      from public.onboarding_profiles
     where questionnaire_complete is true
  loop
    perform public.refresh_questionnaire_fit_scores(v_user_id);
  end loop;
end;
$$;
