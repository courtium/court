create or replace function public.calculate_questionnaire_fit_score(
  p_user_profile public.onboarding_profiles,
  p_candidate_profile public.onboarding_profiles
)
returns table (fit_score smallint, score_breakdown jsonb)
language sql
stable
set search_path = ''
as $$
  with answers as (
    select
      coalesce(p_user_profile.additional_answers, '{}'::jsonb) as u,
      coalesce(p_candidate_profile.additional_answers, '{}'::jsonb) as c
  ),
  points as (
    select
      case
        when nullif(btrim(p_user_profile.religion), '') is not null
         and nullif(btrim(p_candidate_profile.religion), '') is not null
         and lower(btrim(p_user_profile.religion)) = lower(btrim(p_candidate_profile.religion))
        then 10 else 0
      end as religion,

      -- Preference question: points for No or Indifferent.
      case
        when lower(btrim(coalesce(p_user_profile.partner_religion_preference, '')))
             in ('no', 'indifferent')
        then 10 else 0
      end as religion_preference,

      -- Follow-up: points only when the preference answer is Yes and it matches.
      case
        when lower(btrim(coalesce(p_user_profile.partner_religion_preference, ''))) = 'yes'
         and nullif(btrim(p_user_profile.preferred_partner_religion), '') is not null
         and nullif(btrim(p_candidate_profile.religion), '') is not null
         and lower(btrim(p_user_profile.preferred_partner_religion))
             = lower(btrim(p_candidate_profile.religion))
        then 10 else 0
      end as preferred_partner_religion,

      case
        when public.matches_preferred_age(
          p_user_profile.preferred_partner_age_range,
          p_candidate_profile.date_of_birth::date
        )
        then 5 else 0
      end as preferred_age,

      case
        when nullif(btrim(u ->> 'partnerChildren'), '') is not null
         and lower(btrim(u ->> 'partnerChildren')) = lower(btrim(c ->> 'partnerChildren'))
        then 5 else 0
      end as partner_children,

      case
        when nullif(btrim(u ->> 'moreChildren'), '') is not null
         and lower(btrim(u ->> 'moreChildren')) = lower(btrim(c ->> 'moreChildren'))
        then 5 else 0
      end as more_children,

      case
        when nullif(btrim(u ->> 'bodySizeNeckToWaist'), '') is not null
         and lower(btrim(u ->> 'bodySizeNeckToWaist'))
             = lower(btrim(c ->> 'bodySizeNeckToWaist'))
        then 5 else 0
      end as body_size_neck_to_waist,

      case
        when nullif(btrim(u ->> 'bodySizeWaistToAnkle'), '') is not null
         and lower(btrim(u ->> 'bodySizeWaistToAnkle'))
             = lower(btrim(c ->> 'bodySizeWaistToAnkle'))
        then 5 else 0
      end as body_size_waist_to_ankle,

      -- Preference question: points for No or Indifferent.
      case
        when lower(btrim(u ->> 'bodyTypePreference')) in ('no', 'indifferent')
        then 10 else 0
      end as body_type_preference,

      -- Follow-ups: points only when bodyTypePreference is Yes and each answer matches.
      case
        when lower(btrim(u ->> 'bodyTypePreference')) = 'yes'
         and nullif(btrim(u ->> 'preferredBodySizeNeckToWaist'), '') is not null
         and lower(btrim(u ->> 'preferredBodySizeNeckToWaist'))
             = lower(btrim(c ->> 'bodySizeNeckToWaist'))
        then 5 else 0
      end as preferred_body_size_neck_to_waist,

      case
        when lower(btrim(u ->> 'bodyTypePreference')) = 'yes'
         and nullif(btrim(u ->> 'preferredBodySizeWaistToAnkle'), '') is not null
         and lower(btrim(u ->> 'preferredBodySizeWaistToAnkle'))
             = lower(btrim(c ->> 'bodySizeWaistToAnkle'))
        then 5 else 0
      end as preferred_body_size_waist_to_ankle,

      -- Preference question: points for No or Indifferent.
      case
        when lower(btrim(u ->> 'heightPreference')) in ('no', 'indifferent')
        then 10 else 0
      end as height_preference,

      -- Follow-up: points only when heightPreference is Yes and the answer matches.
      case
        when lower(btrim(u ->> 'heightPreference')) = 'yes'
         and nullif(btrim(u ->> 'preferredPartnerHeight'), '') is not null
         and lower(btrim(u ->> 'preferredPartnerHeight')) = lower(btrim(c ->> 'height'))
        then 10 else 0
      end as preferred_height,

      case
        when nullif(btrim(u ->> 'emotionalAvailability'), '') is not null
         and lower(btrim(u ->> 'emotionalAvailability'))
             = lower(btrim(c ->> 'emotionalAvailability'))
        then 10 else 0
      end as emotional_availability,

      case
        when nullif(btrim(u ->> 'manFinancialResponsibility'), '') is not null
         and lower(btrim(u ->> 'manFinancialResponsibility'))
             = lower(btrim(c ->> 'manFinancialResponsibility'))
        then 5 else 0
      end as man_financial_responsibility,

      case
        when nullif(btrim(u ->> 'financialResponsibilityPreference'), '') is not null
         and lower(btrim(u ->> 'financialResponsibilityPreference'))
             = lower(btrim(c ->> 'financialResponsibilityPreference'))
        then 5 else 0
      end as financial_responsibility_preference,

      case
        when nullif(btrim(u ->> 'splitBills'), '') is not null
         and lower(btrim(u ->> 'splitBills')) = lower(btrim(c ->> 'splitBills'))
        then 5 else 0
      end as split_bills
    from answers
  ),
  totals as (
    select
      points.*,
      (
        religion
        + religion_preference
        + preferred_partner_religion
        + preferred_age
        + partner_children
        + more_children
        + body_size_neck_to_waist
        + body_size_waist_to_ankle
        + body_type_preference
        + preferred_body_size_neck_to_waist
        + preferred_body_size_waist_to_ankle
        + height_preference
        + preferred_height
        + emotional_availability
        + man_financial_responsibility
        + financial_responsibility_preference
        + split_bills
      )::integer as raw_points
    from points
  ),
  scored as (
    select
      totals.*,
      raw_points::smallint as fit_score
    from totals
  )
  select
    fit_score,
    pg_catalog.to_jsonb(scored)
      || pg_catalog.jsonb_build_object('max_possible_points', 100)
  from scored;
$$;

revoke all on function public.calculate_questionnaire_fit_score(
  public.onboarding_profiles,
  public.onboarding_profiles
) from public, anon, authenticated;
