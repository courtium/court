begin;

select pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
);

create or replace function public.process_ideal_recommendation_cycle()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz;
  v_local timestamp;
  v_run_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
  );
  v_now := clock_timestamp();
  v_local := v_now at time zone 'Africa/Lagos';

  delete from public.matching_audit where created_at <= v_now - interval '48 hours';
  delete from public.matching_audit_runs where created_at <= v_now - interval '48 hours';

  if extract(isodow from v_local) <> 3 or v_local::time < time '08:00' then
    return;
  end if;

  insert into public.ideal_recommendation_runs
    (run_date, status, phase_started_at, phase_ends_at)
  values (v_local::date, 'male_holding', v_now, v_now + interval '48 hours')
  on conflict (run_date) do nothing
  returning id into v_run_id;
  if v_run_id is null then
    return;
  end if;

  insert into public.matching_audit_runs (run_id, created_at) values (v_run_id, v_now);

  insert into public.matching_audit
    (run_id, male_user_id, female_user_id, male_fit_score, female_fit_score,
     male_score_breakdown, female_score_breakdown, passed_preferences, passed_threshold,
     created_at)
  select v_run_id, m.user_id, f.user_id, ms.fit_score, fs.fit_score,
         ms.score_breakdown, fs.score_breakdown,
         public.matches_strong_preferences(m, f) and public.matches_strong_preferences(f, m),
         ms.fit_score >= 70 and fs.fit_score >= 70, v_now
    from public.onboarding_profiles m
    join public.onboarding_profiles f on lower(f.gender) = 'female'
    cross join lateral public.calculate_questionnaire_fit_score(m, f) ms
    cross join lateral public.calculate_questionnaire_fit_score(f, m) fs
   where lower(m.gender) = 'male'
     and m.questionnaire_complete is true and f.questionnaire_complete is true
     and not exists (select 1 from public.matching_relationship_status s
                     where s.user_id in (m.user_id, f.user_id) and s.in_relationship)
     and not exists (select 1 from public.date_bookings b
                     where b.status = 'confirmed'
                       and b.confirmed_date >= v_local::date
                       and (b.male_user_id in (m.user_id, f.user_id)
                            or b.female_user_id in (m.user_id, f.user_id)));

  delete from public.ideal_recommendations;

  insert into public.ideal_recommendations
    (user_id, candidate_user_id, run_id, user_fit_score, candidate_fit_score)
  select a.male_user_id, a.female_user_id, v_run_id, a.male_fit_score, a.female_fit_score
    from public.matching_audit a
   where a.run_id = v_run_id and a.passed_preferences and a.passed_threshold
  on conflict (user_id, candidate_user_id) do nothing;

  insert into public.ideal_recommendations
    (user_id, candidate_user_id, run_id, user_fit_score, candidate_fit_score)
  select a.female_user_id, a.male_user_id, v_run_id, a.female_fit_score, a.male_fit_score
    from public.matching_audit a
   where a.run_id = v_run_id and a.passed_preferences and a.passed_threshold
  on conflict (user_id, candidate_user_id) do nothing;

  update public.ideal_recommendation_runs
     set status = 'completed', completed_at = clock_timestamp()
   where id = v_run_id;
end;
$$;

commit;
