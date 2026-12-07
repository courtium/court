begin;

create schema matching_refresh_test;

create table matching_refresh_test.onboarding_profiles (
  user_id uuid primary key,
  gender text,
  questionnaire_complete boolean,
  religion text,
  preferred_partner_religion text
);
create table matching_refresh_test.ideal_recommendation_runs (
  id uuid primary key default gen_random_uuid(),
  run_date date unique,
  status text,
  phase_started_at timestamptz,
  phase_ends_at timestamptz,
  completed_at timestamptz
);
create table matching_refresh_test.ideal_recommendations (
  user_id uuid,
  candidate_user_id uuid,
  run_id uuid,
  user_fit_score smallint,
  candidate_fit_score smallint,
  status text default 'new',
  primary key (user_id, candidate_user_id)
);
create table matching_refresh_test.matching_audit_runs (run_id uuid, created_at timestamptz);
create table matching_refresh_test.matching_audit (
  run_id uuid, male_user_id uuid, female_user_id uuid,
  male_fit_score smallint, female_fit_score smallint,
  male_score_breakdown jsonb, female_score_breakdown jsonb,
  passed_preferences boolean, passed_threshold boolean, created_at timestamptz
);
create table matching_refresh_test.matching_relationship_status (user_id uuid, in_relationship boolean);
create table matching_refresh_test.date_bookings (
  status text, confirmed_date date, male_user_id uuid, female_user_id uuid
);

create function matching_refresh_test.calculate_questionnaire_fit_score(
  matching_refresh_test.onboarding_profiles, matching_refresh_test.onboarding_profiles
)
returns table (fit_score smallint, score_breakdown jsonb)
language sql as $$ select 0::smallint, '{}'::jsonb $$;

create function matching_refresh_test.matches_strong_preferences(
  p_user matching_refresh_test.onboarding_profiles, p_candidate matching_refresh_test.onboarding_profiles
)
returns boolean language sql as $$
  select p_user.preferred_partner_religion is null
      or p_user.preferred_partner_religion = p_candidate.religion
$$;

do $$
declare
  definition text;
  male constant uuid := '00000000-0000-0000-0000-000000000001';
  incompatible constant uuid := '00000000-0000-0000-0000-000000000002';
  eligible constant uuid := '00000000-0000-0000-0000-000000000003';
  accepted constant uuid := '00000000-0000-0000-0000-000000000004';
  old_run constant uuid := '00000000-0000-0000-0000-000000000005';
  new_candidate constant uuid := '00000000-0000-0000-0000-000000000006';
begin
  definition := pg_get_functiondef('public.process_ideal_recommendation_cycle()'::regprocedure);
  definition := replace(definition, 'public.', 'matching_refresh_test.');
  definition := replace(definition, 'v_now := clock_timestamp();',
                         'v_now := ''2026-11-18 10:00:00+00''::timestamptz;');
  if position('2026-11-18 10:00:00+00' in definition) = 0 then
    raise exception 'Could not set a Wednesday test time';
  end if;
  execute definition;

  insert into matching_refresh_test.onboarding_profiles values
    (male, 'male', true, 'Christianity', null),
    (incompatible, 'female', true, 'Christianity', 'Islam'),
    (eligible, 'female', true, 'Christianity', null),
    (accepted, 'female', true, 'Christianity', null),
    (new_candidate, 'female', true, 'Islam', 'Islam');
  insert into matching_refresh_test.ideal_recommendations values
    (male, incompatible, old_run, 90, 90, 'invited'),
    (incompatible, male, old_run, 90, 90, 'invited'),
    (male, eligible, old_run, 90, 90, 'invited'),
    (eligible, male, old_run, 90, 90, 'invited'),
    (male, accepted, old_run, 90, 90, 'accepted'),
    (accepted, male, old_run, 90, 90, 'accepted');

  perform matching_refresh_test.process_ideal_recommendation_cycle();

  if (select count(*) from matching_refresh_test.ideal_recommendations
      where (user_id = new_candidate or candidate_user_id = new_candidate)
        and status = 'new' and user_fit_score = 0 and candidate_fit_score = 0) <> 2 then
    raise exception 'A zero-scoring pair must be recommended in both directions';
  end if;
  if (select count(*) from matching_refresh_test.ideal_recommendations
      where (user_id = incompatible or candidate_user_id = incompatible) and status = 'invited'
        and user_fit_score = 0 and candidate_fit_score = 0) <> 2 then
    raise exception 'An existing invite must retain its status and receive its recalculated scores';
  end if;
  if (select count(*) from matching_refresh_test.ideal_recommendations
      where (user_id = eligible or candidate_user_id = eligible) and status = 'invited') <> 2 then
    raise exception 'An existing invite must retain its status in both directions';
  end if;
  if (select count(*) from matching_refresh_test.ideal_recommendations
      where (user_id = accepted or candidate_user_id = accepted) and status = 'accepted') <> 2 then
    raise exception 'An accepted match must retain its status in both directions';
  end if;

  update matching_refresh_test.ideal_recommendations
     set status = 'invited'
   where user_id = eligible or candidate_user_id = eligible;
  perform matching_refresh_test.process_ideal_recommendation_cycle();
  if (select count(*) from matching_refresh_test.ideal_recommendations
      where (user_id = eligible or candidate_user_id = eligible) and status = 'invited') <> 2 then
    raise exception 'A repeated call on the same day must not clear invites';
  end if;
end;
$$;

rollback;
