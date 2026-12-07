begin;

select pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
);

-- A strong preference must be met by the other profile, in either direction.
create or replace function public.matches_strong_preferences(
  p_user public.onboarding_profiles,
  p_candidate public.onboarding_profiles
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (
    (p_user.partner_religion_preference is distinct from 'Yes' or
     (nullif(btrim(p_user.preferred_partner_religion), '') is not null
      and p_user.preferred_partner_religion = p_candidate.religion))
    and
    (p_user.additional_answers ->> 'bodyTypePreference' is distinct from 'Yes' or
     (nullif(btrim(p_user.additional_answers ->> 'preferredBodySizeNeckToWaist'), '') is not null
      and p_user.additional_answers ->> 'preferredBodySizeNeckToWaist' = p_candidate.additional_answers ->> 'bodySizeNeckToWaist'
      and nullif(btrim(p_user.additional_answers ->> 'preferredBodySizeWaistToAnkle'), '') is not null
      and p_user.additional_answers ->> 'preferredBodySizeWaistToAnkle' = p_candidate.additional_answers ->> 'bodySizeWaistToAnkle'))
    and
    (p_user.additional_answers ->> 'heightPreference' is distinct from 'Yes' or
     (nullif(btrim(p_user.additional_answers ->> 'preferredPartnerHeight'), '') is not null
      and p_user.additional_answers ->> 'preferredPartnerHeight' = p_candidate.additional_answers ->> 'height'))
  ) is true;
$$;

revoke all on function public.matches_strong_preferences(
  public.onboarding_profiles, public.onboarding_profiles
) from public, anon, authenticated;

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

  delete from public.ideal_recommendations where status = 'new';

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

-- Remove stale suggestions, but do not disrupt invitations or accepted matches.
delete from public.ideal_recommendations r
using public.onboarding_profiles u, public.onboarding_profiles c
where r.user_id = u.user_id and r.candidate_user_id = c.user_id
  and r.status = 'new'
  and (
    u.questionnaire_complete is not true or c.questionnaire_complete is not true
    or not (public.matches_strong_preferences(u, c) and public.matches_strong_preferences(c, u))
    or (select fit_score from public.calculate_questionnaire_fit_score(u, c)) < 70
    or (select fit_score from public.calculate_questionnaire_fit_score(c, u)) < 70
  );

update public.ideal_recommendations r
set user_fit_score = (select fit_score from public.calculate_questionnaire_fit_score(u, c)),
    candidate_fit_score = (select fit_score from public.calculate_questionnaire_fit_score(c, u))
from public.onboarding_profiles u, public.onboarding_profiles c
where r.user_id = u.user_id and r.candidate_user_id = c.user_id and r.status = 'new';

create or replace function public.refresh_questionnaire_fit_scores_after_profile_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.questionnaire_complete is true then
    perform public.refresh_questionnaire_fit_scores(new.user_id);
  else
    delete from public.questionnaire_fit_scores
     where user_id = new.user_id or candidate_user_id = new.user_id;
  end if;

  delete from public.ideal_recommendations r
  using public.onboarding_profiles u, public.onboarding_profiles c
  where r.user_id = u.user_id and r.candidate_user_id = c.user_id
    and (r.user_id = new.user_id or r.candidate_user_id = new.user_id)
    and r.status = 'new'
    and (
      u.questionnaire_complete is not true or c.questionnaire_complete is not true
      or not (public.matches_strong_preferences(u, c) and public.matches_strong_preferences(c, u))
      or not exists (
        select 1 from public.questionnaire_fit_scores s
        where s.user_id = u.user_id and s.candidate_user_id = c.user_id and s.fit_score >= 70
      )
      or not exists (
        select 1 from public.questionnaire_fit_scores s
        where s.user_id = c.user_id and s.candidate_user_id = u.user_id and s.fit_score >= 70
      )
    );

  update public.ideal_recommendations r
  set user_fit_score = user_score.fit_score,
      candidate_fit_score = candidate_score.fit_score
  from public.questionnaire_fit_scores user_score, public.questionnaire_fit_scores candidate_score
  where r.status = 'new'
    and (r.user_id = new.user_id or r.candidate_user_id = new.user_id)
    and user_score.user_id = r.user_id and user_score.candidate_user_id = r.candidate_user_id
    and candidate_score.user_id = r.candidate_user_id and candidate_score.candidate_user_id = r.user_id;
  return new;
end;
$$;

commit;