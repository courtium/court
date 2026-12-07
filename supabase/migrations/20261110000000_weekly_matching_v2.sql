-- Wednesday matching: publish immediately and retain a staff-only audit for 48 hours.
begin;

select pg_catalog.pg_advisory_xact_lock(
  pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
);

create table public.matching_staff (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.matching_staff enable row level security;
revoke all on public.matching_staff from public, anon, authenticated;

create table public.matching_relationship_status (
  user_id uuid primary key references auth.users(id) on delete cascade,
  in_relationship boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.matching_relationship_status enable row level security;
revoke all on public.matching_relationship_status from public, anon, authenticated;

create function public.get_my_matching_status()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select s.in_relationship from public.matching_relationship_status s
                   where s.user_id = auth.uid()), false);
$$;

create function public.set_my_matching_status(p_in_relationship boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or p_in_relationship is null then
    raise exception 'An authenticated user and relationship status are required';
  end if;
  insert into public.matching_relationship_status(user_id, in_relationship)
  values (auth.uid(), p_in_relationship)
  on conflict (user_id) do update
    set in_relationship = excluded.in_relationship, updated_at = now();
end;
$$;

create function public.is_matching_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.matching_staff where user_id = auth.uid());
$$;

create table public.matching_audit (
  run_id uuid not null references public.ideal_recommendation_runs(id) on delete cascade,
  male_user_id uuid not null references auth.users(id) on delete cascade,
  female_user_id uuid not null references auth.users(id) on delete cascade,
  male_fit_score smallint not null,
  female_fit_score smallint not null,
  male_score_breakdown jsonb not null,
  female_score_breakdown jsonb not null,
  passed_preferences boolean not null,
  passed_threshold boolean not null,
  created_at timestamptz not null default now(),
  primary key (run_id, male_user_id, female_user_id)
);
alter table public.matching_audit enable row level security;
revoke all on public.matching_audit from public, anon, authenticated;

create table public.matching_audit_runs (
  run_id uuid primary key references public.ideal_recommendation_runs(id) on delete cascade,
  created_at timestamptz not null
);
alter table public.matching_audit_runs enable row level security;
revoke all on public.matching_audit_runs from public, anon, authenticated;

create function public.get_matching_audit_runs()
returns table (run_date date, created_at timestamptz, scored_pairs bigint, passed_pairs bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_matching_staff() then
    raise exception 'Staff access required';
  end if;
  return query
  select r.run_date, ar.created_at, count(a.male_user_id),
         count(a.male_user_id) filter (where a.passed_preferences and a.passed_threshold)
    from public.matching_audit_runs ar
    join public.ideal_recommendation_runs r on r.id = ar.run_id
    left join public.matching_audit a on a.run_id = ar.run_id
   where ar.created_at > now() - interval '48 hours'
   group by r.run_date, ar.created_at
   order by ar.created_at desc;
end;
$$;

create function public.get_matching_audit()
returns table (
  run_date date, male_user_id uuid, female_user_id uuid,
  male_first_name text, female_first_name text,
  male_fit_score smallint, female_fit_score smallint,
  male_score_breakdown jsonb, female_score_breakdown jsonb,
  passed_preferences boolean, passed_threshold boolean, created_at timestamptz
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_matching_staff() then
    raise exception 'Staff access required';
  end if;
  return query
  select r.run_date, a.male_user_id, a.female_user_id,
         m.first_name, f.first_name, a.male_fit_score, a.female_fit_score,
         a.male_score_breakdown, a.female_score_breakdown,
         a.passed_preferences, a.passed_threshold, a.created_at
    from public.matching_audit a
    join public.ideal_recommendation_runs r on r.id = a.run_id
    join public.onboarding_profiles m on m.user_id = a.male_user_id
    join public.onboarding_profiles f on f.user_id = a.female_user_id
   where a.created_at > now() - interval '48 hours'
   order by r.run_date desc, m.first_name, f.first_name;
end;
$$;

revoke all on function public.get_my_matching_status() from public, anon;
revoke all on function public.set_my_matching_status(boolean) from public, anon;
revoke all on function public.is_matching_staff() from public, anon;
revoke all on function public.get_matching_audit() from public, anon;
revoke all on function public.get_matching_audit_runs() from public, anon;
grant execute on function public.get_my_matching_status() to authenticated;
grant execute on function public.set_my_matching_status(boolean) to authenticated;
grant execute on function public.is_matching_staff() to authenticated;
grant execute on function public.get_matching_audit() to authenticated;
grant execute on function public.get_matching_audit_runs() to authenticated;

-- Retire in-progress legacy cycles without publishing their stale holding rows.
update public.ideal_recommendation_runs
   set status = 'completed', completed_at = now()
 where status <> 'completed';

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

  -- Stage 1: record both directional scores for every available male/female pair.
  insert into public.matching_audit
    (run_id, male_user_id, female_user_id, male_fit_score, female_fit_score,
     male_score_breakdown, female_score_breakdown, passed_preferences, passed_threshold,
     created_at)
  select v_run_id, m.user_id, f.user_id, ms.fit_score, fs.fit_score,
         ms.score_breakdown, fs.score_breakdown,
         (
           (m.partner_religion_preference is distinct from 'Yes' or
            (nullif(btrim(m.preferred_partner_religion), '') is not null
             and m.preferred_partner_religion = f.religion))
           and
           (m.additional_answers ->> 'bodyTypePreference' is distinct from 'Yes' or
            (nullif(btrim(m.additional_answers ->> 'preferredBodySizeNeckToWaist'), '') is not null
             and m.additional_answers ->> 'preferredBodySizeNeckToWaist' = f.additional_answers ->> 'bodySizeNeckToWaist'
             and nullif(btrim(m.additional_answers ->> 'preferredBodySizeWaistToAnkle'), '') is not null
             and m.additional_answers ->> 'preferredBodySizeWaistToAnkle' = f.additional_answers ->> 'bodySizeWaistToAnkle'))
           and
           (m.additional_answers ->> 'heightPreference' is distinct from 'Yes' or
            (nullif(btrim(m.additional_answers ->> 'preferredPartnerHeight'), '') is not null
             and m.additional_answers ->> 'preferredPartnerHeight' = f.additional_answers ->> 'height'))
         ) is true,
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

  -- Stage 2: refresh unacted-on recommendations; preserve invites and accepted matches.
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

commit;
