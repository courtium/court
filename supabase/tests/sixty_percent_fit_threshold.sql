begin;

create schema fit_threshold_test;
create table fit_threshold_test.onboarding_profiles (
  user_id uuid primary key, first_name text, surname text, gender text,
  questionnaire_complete boolean, profile_photo_url text, location_state text,
  location_lga text, origin_state text, origin_lga text, religion text,
  partner_religion_preference text, preferred_partner_religion text,
  preferred_partner_age_range text, additional_answers jsonb, date_of_birth date
);
create table fit_threshold_test.scores (user_id uuid, candidate_id uuid, score smallint);
create table fit_threshold_test.ideal_recommendation_runs (
  id uuid primary key default gen_random_uuid(), run_date date unique, status text,
  phase_started_at timestamptz, phase_ends_at timestamptz, completed_at timestamptz
);
create table fit_threshold_test.ideal_recommendations (
  user_id uuid, candidate_user_id uuid, run_id uuid,
  user_fit_score smallint, candidate_fit_score smallint, status text default 'new',
  created_at timestamptz default now(), primary key (user_id, candidate_user_id)
);
create table fit_threshold_test.matching_audit_runs (run_id uuid, created_at timestamptz);
create table fit_threshold_test.matching_audit (
  run_id uuid, male_user_id uuid, female_user_id uuid, male_fit_score smallint,
  female_fit_score smallint, male_score_breakdown jsonb, female_score_breakdown jsonb,
  passed_preferences boolean, passed_threshold boolean, created_at timestamptz
);
create table fit_threshold_test.matching_relationship_status (user_id uuid, in_relationship boolean);
create table fit_threshold_test.date_bookings (
  status text, confirmed_date date, male_user_id uuid, female_user_id uuid
);
create function fit_threshold_test.calculate_questionnaire_fit_score(
  p_user fit_threshold_test.onboarding_profiles, p_candidate fit_threshold_test.onboarding_profiles
)
returns table (fit_score smallint, score_breakdown jsonb)
language sql as $$
  select score, '{}'::jsonb from fit_threshold_test.scores
  where user_id = p_user.user_id and candidate_id = p_candidate.user_id
$$;
create function fit_threshold_test.matches_strong_preferences(
  fit_threshold_test.onboarding_profiles, fit_threshold_test.onboarding_profiles
)
returns boolean language sql as $$ select true $$;

do $$
declare
  definition text;
  name text;
  male constant uuid := '00000000-0000-0000-0000-000000000001';
  both_sixty constant uuid := '00000000-0000-0000-0000-000000000002';
  male_below constant uuid := '00000000-0000-0000-0000-000000000003';
  female_below constant uuid := '00000000-0000-0000-0000-000000000004';
begin
  foreach name in array array['process_ideal_recommendation_cycle', 'get_my_ideal_recommendations_unverified', 'validate_recommendation_status_change'] loop
    definition := pg_get_functiondef(('public.' || name || '()')::regprocedure);
    definition := replace(definition, 'public.', 'fit_threshold_test.');
    if name = 'process_ideal_recommendation_cycle' then
      definition := replace(definition, 'v_now := clock_timestamp();',
                            'v_now := ''2026-11-18 10:00:00+00''::timestamptz;');
      if position('2026-11-18 10:00:00+00' in definition) = 0 then
        raise exception 'Could not set a Wednesday test time';
      end if;
    end if;
    execute definition;
  end loop;
  execute 'create trigger validate_status before update of status on fit_threshold_test.ideal_recommendations for each row execute function fit_threshold_test.validate_recommendation_status_change()';

  insert into fit_threshold_test.onboarding_profiles (user_id, first_name, gender, questionnaire_complete, date_of_birth)
    values (male, 'Male', 'male', true, '1990-01-01'),
      (both_sixty, 'Sixty', 'female', true, '1990-01-01'),
      (male_below, 'Male below', 'female', true, '1990-01-01'),
      (female_below, 'Female below', 'female', true, '1990-01-01');
  insert into fit_threshold_test.scores values
    (male, both_sixty, 60), (both_sixty, male, 60),
    (male, male_below, 59), (male_below, male, 100),
    (male, female_below, 100), (female_below, male, 59);

  insert into fit_threshold_test.ideal_recommendations
    (user_id, candidate_user_id, user_fit_score, candidate_fit_score, status)
    values (male, male_below, 59, 100, 'invited'),
      (male, female_below, 100, 59, 'accepted');
  perform fit_threshold_test.process_ideal_recommendation_cycle();
  if (select count(*) from fit_threshold_test.ideal_recommendations) <> 4
     or (select count(*) from fit_threshold_test.ideal_recommendations
         where user_id in (male, both_sixty) and candidate_user_id in (male, both_sixty)) <> 2 then
    raise exception 'Only the pair at 60 in both directions should be recommended';
  end if;
  if (select count(*) from fit_threshold_test.matching_audit where passed_threshold) <> 1 then
    raise exception 'Audit must use the same threshold';
  end if;

  perform set_config('request.jwt.claim.sub', male::text, true);
  if (select count(*) from fit_threshold_test.get_my_ideal_recommendations_unverified()) <> 1 then
    raise exception 'Existing invites and accepted matches below 60 must be hidden';
  end if;
  if (select count(*) from fit_threshold_test.ideal_recommendations where status in ('invited', 'accepted')) <> 2 then
    raise exception 'Applying the threshold must not delete existing records';
  end if;

  update fit_threshold_test.ideal_recommendations set status = 'invited'
    where user_id = male and candidate_user_id = both_sixty;
  begin
    update fit_threshold_test.ideal_recommendations set status = 'accepted'
      where user_id = male and candidate_user_id = male_below;
    raise exception 'Below-threshold acceptance unexpectedly succeeded';
  exception when raise_exception then
    if sqlerrm not like '%60%fit score threshold%' then raise; end if;
  end;
  update fit_threshold_test.scores set score = 59 where user_id = male and candidate_id = both_sixty;
  if (select count(*) from fit_threshold_test.get_my_ideal_recommendations_unverified()) <> 0 then
    raise exception 'Visibility must use current scores';
  end if;
end;
$$;

rollback;
