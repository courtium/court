begin;

select pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
);

alter table public.ideal_recommendations
  drop constraint ideal_recommendations_user_fit_score_check,
  drop constraint ideal_recommendations_candidate_fit_score_check;
alter table public.ideal_recommendations
  add constraint ideal_recommendations_user_fit_score_check check (user_fit_score between 0 and 100),
  add constraint ideal_recommendations_candidate_fit_score_check check (candidate_fit_score between 0 and 100);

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
         ms.fit_score >= 60 and fs.fit_score >= 60, v_now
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

  delete from public.ideal_recommendations where status = 'new';

  insert into public.ideal_recommendations
    (user_id, candidate_user_id, run_id, user_fit_score, candidate_fit_score)
  select a.male_user_id, a.female_user_id, v_run_id, a.male_fit_score, a.female_fit_score
    from public.matching_audit a
   where a.run_id = v_run_id and a.passed_threshold
  on conflict (user_id, candidate_user_id) do nothing;

  insert into public.ideal_recommendations
    (user_id, candidate_user_id, run_id, user_fit_score, candidate_fit_score)
  select a.female_user_id, a.male_user_id, v_run_id, a.female_fit_score, a.male_fit_score
    from public.matching_audit a
   where a.run_id = v_run_id and a.passed_threshold
  on conflict (user_id, candidate_user_id) do nothing;

  update public.ideal_recommendation_runs
     set status = 'completed', completed_at = clock_timestamp()
   where id = v_run_id;
end;
$$;

create or replace function public.get_my_ideal_recommendations_unverified()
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
     and us.fit_score >= 60 and cs.fit_score >= 60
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
       and us.fit_score >= 60 and cs.fit_score >= 60
  ) then
    raise exception 'This recommendation no longer meets the 60%% fit score threshold';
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
