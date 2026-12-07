begin;

drop function if exists public.get_my_ideal_recommendations();

create function public.get_my_ideal_recommendations()
returns table (
  candidate_user_id uuid,
  first_name text,
  surname text,
  gender text,
  profile_photo_url text,
  location_state text,
  location_lga text,
  origin_state text,
  origin_lga text,
  religion text,
  partner_religion_preference text,
  preferred_partner_religion text,
  preferred_partner_age_range text,
  additional_answers jsonb,
  user_fit_score smallint,
  candidate_fit_score smallint,
  status text,
  age integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    candidate.user_id,
    candidate.first_name,
    candidate.surname,
    candidate.gender,
    candidate.profile_photo_url,
    candidate.location_state,
    candidate.location_lga,
    candidate.origin_state,
    candidate.origin_lga,
    candidate.religion,
    candidate.partner_religion_preference,
    candidate.preferred_partner_religion,
    candidate.preferred_partner_age_range,
    coalesce(candidate.additional_answers, '{}'::jsonb),
    recommendation.user_fit_score,
    recommendation.candidate_fit_score,
    recommendation.status,
    extract(year from pg_catalog.age(current_date, candidate.date_of_birth::date))::integer
  from public.ideal_recommendations as recommendation
  join public.onboarding_profiles as current_user_profile
    on current_user_profile.user_id = recommendation.user_id
  join public.onboarding_profiles as candidate
    on candidate.user_id = recommendation.candidate_user_id
  where recommendation.user_id = (select auth.uid())
    and candidate.questionnaire_complete is true
    and (
      (
        lower(current_user_profile.gender) = 'male'
        and recommendation.status in ('new', 'invited', 'accepted')
      )
      or (
        lower(current_user_profile.gender) = 'female'
        and recommendation.status in ('invited', 'accepted')
      )
    )
  order by recommendation.created_at desc, candidate.first_name;
$$;

revoke all on function public.get_my_ideal_recommendations()
  from public, anon;
grant execute on function public.get_my_ideal_recommendations()
  to authenticated;

commit;
