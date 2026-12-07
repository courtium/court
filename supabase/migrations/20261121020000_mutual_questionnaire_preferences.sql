begin;

select pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
);

create or replace function public.matches_preferred_age(p_range text, p_date_of_birth date)
returns boolean
language sql stable set search_path = ''
as $$
  select case p_range
    when 'I am indifferent' then true
    when '27-32' then extract(year from pg_catalog.age((now() at time zone 'Africa/Lagos')::date, p_date_of_birth)) between 27 and 32
    when '33-38' then extract(year from pg_catalog.age((now() at time zone 'Africa/Lagos')::date, p_date_of_birth)) between 33 and 38
    when '38+' then extract(year from pg_catalog.age((now() at time zone 'Africa/Lagos')::date, p_date_of_birth)) >= 38
    else false
  end is true;
$$;

create or replace function public.matches_children_preference(p_answers jsonb, p_candidate_answers jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select case
    when p_candidate_answers ->> 'childrenCount' not in ('0', '1', '2', '3+') then false
    when p_answers ->> 'partnerChildren' = 'No' then p_candidate_answers ->> 'childrenCount' = '0'
    when p_answers ->> 'partnerChildren' in ('Yes', 'Depending on how many') then
      case p_answers ->> 'partnerChildrenMaximum'
        when '1' then p_candidate_answers ->> 'childrenCount' in ('0', '1')
        when '2' then p_candidate_answers ->> 'childrenCount' in ('0', '1', '2')
        when '3+' then p_candidate_answers ->> 'childrenCount' in ('0', '1', '2', '3+')
        else false
      end
    else false
  end is true;
$$;

create or replace function public.matches_future_children(p_answers jsonb, p_candidate_answers jsonb)
returns boolean
language sql immutable set search_path = ''
as $$
  select (p_answers ->> 'moreChildren' in ('Yes', 'No')
          and p_answers ->> 'moreChildren' = p_candidate_answers ->> 'moreChildren') is true;
$$;

create or replace function public.matches_strong_preferences(
  p_user public.onboarding_profiles, p_candidate public.onboarding_profiles
)
returns boolean
language sql stable set search_path = ''
as $$
  select (
    public.matches_preferred_age(p_user.preferred_partner_age_range, p_candidate.date_of_birth::date)
    and public.matches_children_preference(p_user.additional_answers, p_candidate.additional_answers)
    and public.matches_future_children(p_user.additional_answers, p_candidate.additional_answers)
    and (p_user.partner_religion_preference in ('No', 'I’m Indifferent', 'I''m Indifferent') or
      (p_user.partner_religion_preference = 'Yes'
       and nullif(btrim(p_user.preferred_partner_religion), '') is not null
       and p_user.preferred_partner_religion = p_candidate.religion))
    and (p_user.additional_answers ->> 'bodyTypePreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') or
      (p_user.additional_answers ->> 'bodyTypePreference' = 'Yes'
       and nullif(btrim(p_user.additional_answers ->> 'preferredBodySizeNeckToWaist'), '') is not null
       and p_user.additional_answers ->> 'preferredBodySizeNeckToWaist' = p_candidate.additional_answers ->> 'bodySizeNeckToWaist'
       and nullif(btrim(p_user.additional_answers ->> 'preferredBodySizeWaistToAnkle'), '') is not null
       and p_user.additional_answers ->> 'preferredBodySizeWaistToAnkle' = p_candidate.additional_answers ->> 'bodySizeWaistToAnkle'))
    and (p_user.additional_answers ->> 'heightPreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') or
      (p_user.additional_answers ->> 'heightPreference' = 'Yes'
       and nullif(btrim(p_user.additional_answers ->> 'preferredPartnerHeight'), '') is not null
       and p_user.additional_answers ->> 'preferredPartnerHeight' = p_candidate.additional_answers ->> 'height'))
  ) is true;
$$;

create or replace function public.calculate_questionnaire_fit_score(
  p_user_profile public.onboarding_profiles, p_candidate_profile public.onboarding_profiles
)
returns table (fit_score smallint, score_breakdown jsonb)
language plpgsql stable set search_path = ''
as $$
declare
  u jsonb := coalesce(p_user_profile.additional_answers, '{}'::jsonb);
  c jsonb := coalesce(p_candidate_profile.additional_answers, '{}'::jsonb);
  v_religion numeric := 0;
  v_religion_preference numeric := 0;
  v_preferred_age numeric := 0;
  v_partner_children numeric := 0;
  v_more_children numeric := 0;
  v_body_size numeric := 0;
  v_body_type_preference numeric := 0;
  v_height_preference numeric := 0;
  v_emotional_availability numeric := 0;
begin
  if nullif(btrim(coalesce(p_candidate_profile.religion, '')), '') is not null then
    v_religion := 10;
  end if;
  if p_user_profile.partner_religion_preference in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_religion_preference := 10;
  elsif p_user_profile.partner_religion_preference = 'Yes' then
    v_religion_preference := 5;
    if nullif(btrim(p_user_profile.preferred_partner_religion), '') is not null
       and p_user_profile.preferred_partner_religion = p_candidate_profile.religion then
      v_religion_preference := v_religion_preference + 5;
    end if;
  end if;
  if public.matches_preferred_age(p_user_profile.preferred_partner_age_range, p_candidate_profile.date_of_birth::date) then
    v_preferred_age := 10;
  end if;
  if u ->> 'partnerChildren' = 'No' then
    if public.matches_children_preference(u, c) then v_partner_children := 10; end if;
  elsif u ->> 'partnerChildren' in ('Yes', 'Depending on how many') then
    v_partner_children := 5;
    if public.matches_children_preference(u, c) then v_partner_children := v_partner_children + 5; end if;
  end if;
  if public.matches_future_children(u, c) then v_more_children := 10; end if;
  if nullif(btrim(coalesce(c ->> 'bodySizeNeckToWaist', '')), '') is not null then v_body_size := v_body_size + 10; end if;
  if nullif(btrim(coalesce(c ->> 'bodySizeWaistToAnkle', '')), '') is not null then v_body_size := v_body_size + 10; end if;
  if u ->> 'bodyTypePreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_body_type_preference := 10;
  elsif u ->> 'bodyTypePreference' = 'Yes' then
    v_body_type_preference := 5;
    if nullif(btrim(u ->> 'preferredBodySizeNeckToWaist'), '') is not null
       and u ->> 'preferredBodySizeNeckToWaist' = c ->> 'bodySizeNeckToWaist' then
      v_body_type_preference := v_body_type_preference + 2;
    end if;
    if nullif(btrim(u ->> 'preferredBodySizeWaistToAnkle'), '') is not null
       and u ->> 'preferredBodySizeWaistToAnkle' = c ->> 'bodySizeWaistToAnkle' then
      v_body_type_preference := v_body_type_preference + 3;
    end if;
  end if;
  if u ->> 'heightPreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_height_preference := 10;
  elsif u ->> 'heightPreference' = 'Yes' then
    v_height_preference := 5;
    if nullif(btrim(u ->> 'preferredPartnerHeight'), '') is not null
       and u ->> 'preferredPartnerHeight' = c ->> 'height' then
      v_height_preference := v_height_preference + 5;
    end if;
  end if;
  v_emotional_availability := case c ->> 'emotionalAvailability' when 'Yes' then 10 when 'I can try to' then 5 else 0 end;

  return query select
    round(v_religion + v_religion_preference + v_preferred_age + v_partner_children +
          v_more_children + v_body_size + v_body_type_preference + v_height_preference +
          v_emotional_availability)::smallint,
    jsonb_build_object(
      'religion', v_religion, 'religion_preference', v_religion_preference,
      'preferred_age', v_preferred_age, 'partner_children', v_partner_children,
      'more_children', v_more_children, 'body_size', v_body_size,
      'body_type_preference', v_body_type_preference, 'height', 0,
      'height_preference', v_height_preference, 'emotional_availability', v_emotional_availability
    );
end;
$$;

revoke all on function public.matches_preferred_age(text, date) from public, anon, authenticated;
revoke all on function public.matches_children_preference(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.matches_future_children(jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.matches_strong_preferences(public.onboarding_profiles, public.onboarding_profiles) from public, anon, authenticated;
revoke all on function public.calculate_questionnaire_fit_score(public.onboarding_profiles, public.onboarding_profiles) from public, anon, authenticated;

-- Recompute directional scores before invalidating and updating existing recommendations.
do $$
declare v_user_id uuid;
begin
  for v_user_id in select user_id from public.onboarding_profiles where questionnaire_complete is true loop
    perform public.refresh_questionnaire_fit_scores(v_user_id);
  end loop;
end;
$$;

delete from public.ideal_recommendations r
using public.onboarding_profiles u, public.onboarding_profiles c
where r.user_id = u.user_id and r.candidate_user_id = c.user_id
  and (u.questionnaire_complete is not true or c.questionnaire_complete is not true
    or not (public.matches_strong_preferences(u, c) and public.matches_strong_preferences(c, u))
    or not exists (select 1 from public.questionnaire_fit_scores s where s.user_id = u.user_id and s.candidate_user_id = c.user_id and s.fit_score >= 70)
    or not exists (select 1 from public.questionnaire_fit_scores s where s.user_id = c.user_id and s.candidate_user_id = u.user_id and s.fit_score >= 70));

update public.ideal_recommendations r
set user_fit_score = us.fit_score, candidate_fit_score = cs.fit_score
from public.questionnaire_fit_scores us, public.questionnaire_fit_scores cs
where us.user_id = r.user_id and us.candidate_user_id = r.candidate_user_id
  and cs.user_id = r.candidate_user_id and cs.candidate_user_id = r.user_id;

create or replace function public.refresh_questionnaire_fit_scores_after_profile_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.questionnaire_complete is true then
    perform public.refresh_questionnaire_fit_scores(new.user_id);
  else
    delete from public.questionnaire_fit_scores where user_id = new.user_id or candidate_user_id = new.user_id;
  end if;
  delete from public.ideal_recommendations r
  using public.onboarding_profiles u, public.onboarding_profiles c
  where r.user_id = u.user_id and r.candidate_user_id = c.user_id
    and (r.user_id = new.user_id or r.candidate_user_id = new.user_id)
    and (u.questionnaire_complete is not true or c.questionnaire_complete is not true
      or not (public.matches_strong_preferences(u, c) and public.matches_strong_preferences(c, u))
      or not exists (select 1 from public.questionnaire_fit_scores s where s.user_id = u.user_id and s.candidate_user_id = c.user_id and s.fit_score >= 70)
      or not exists (select 1 from public.questionnaire_fit_scores s where s.user_id = c.user_id and s.candidate_user_id = u.user_id and s.fit_score >= 70));
  update public.ideal_recommendations r
  set user_fit_score = us.fit_score, candidate_fit_score = cs.fit_score
  from public.questionnaire_fit_scores us, public.questionnaire_fit_scores cs
  where (r.user_id = new.user_id or r.candidate_user_id = new.user_id)
    and us.user_id = r.user_id and us.candidate_user_id = r.candidate_user_id
    and cs.user_id = r.candidate_user_id and cs.candidate_user_id = r.user_id;
  return new;
end;
$$;

-- A birthday can invalidate an age range without a profile update.
create or replace function public.get_my_ideal_recommendations()
returns table (
  candidate_user_id uuid, first_name text, surname text, gender text,
  profile_photo_url text, location_state text, location_lga text,
  origin_state text, origin_lga text, religion text,
  partner_religion_preference text, preferred_partner_religion text,
  preferred_partner_age_range text, additional_answers jsonb,
  user_fit_score smallint, candidate_fit_score smallint, status text, age integer
)
language sql stable security definer set search_path = ''
as $$
  select c.user_id, c.first_name, c.surname, c.gender, c.profile_photo_url,
         c.location_state, c.location_lga, c.origin_state, c.origin_lga,
         c.religion, c.partner_religion_preference, c.preferred_partner_religion,
         c.preferred_partner_age_range, coalesce(c.additional_answers, '{}'::jsonb),
         us.fit_score, cs.fit_score, r.status,
         extract(year from pg_catalog.age((now() at time zone 'Africa/Lagos')::date, c.date_of_birth::date))::integer
    from public.ideal_recommendations r
    join public.onboarding_profiles u on u.user_id = r.user_id
    join public.onboarding_profiles c on c.user_id = r.candidate_user_id
    cross join lateral public.calculate_questionnaire_fit_score(u, c) us
    cross join lateral public.calculate_questionnaire_fit_score(c, u) cs
   where r.user_id = (select auth.uid())
     and u.questionnaire_complete is true and c.questionnaire_complete is true
     and public.matches_strong_preferences(u, c) and public.matches_strong_preferences(c, u)
     and us.fit_score >= 70 and cs.fit_score >= 70
     and ((lower(u.gender) = 'male' and r.status in ('new', 'invited', 'accepted'))
       or (lower(u.gender) = 'female' and r.status in ('invited', 'accepted')))
   order by r.created_at desc, c.first_name;
$$;

create or replace function public.validate_recommendation_status_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status in ('invited', 'accepted') and not exists (
    select 1
      from public.onboarding_profiles u
      join public.onboarding_profiles c on c.user_id = new.candidate_user_id
      cross join lateral public.calculate_questionnaire_fit_score(u, c) us
      cross join lateral public.calculate_questionnaire_fit_score(c, u) cs
     where u.user_id = new.user_id
       and u.questionnaire_complete is true and c.questionnaire_complete is true
       and public.matches_strong_preferences(u, c) and public.matches_strong_preferences(c, u)
       and us.fit_score >= 70 and cs.fit_score >= 70
  ) then
    raise exception 'This recommendation no longer meets both users'' preferences';
  end if;
  return new;
end;
$$;

revoke all on function public.validate_recommendation_status_change() from public, anon, authenticated;
drop trigger if exists validate_recommendation_status_change on public.ideal_recommendations;
create trigger validate_recommendation_status_change
  before update of status on public.ideal_recommendations
  for each row execute function public.validate_recommendation_status_change();

commit;
