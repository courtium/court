create extension if not exists pg_cron;

create table if not exists public.ideal_recommendation_runs (
  id uuid primary key default gen_random_uuid(),
  run_date date not null unique,
  status text not null check (status in ('male_holding', 'female_holding', 'completed')),
  phase_started_at timestamptz not null,
  phase_ends_at timestamptz not null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ideal_recommendation_holding (
  run_id uuid not null references public.ideal_recommendation_runs (id) on delete cascade,
  phase text not null check (phase in ('male_search', 'female_search')),
  user_id uuid not null references auth.users (id) on delete cascade,
  candidate_user_id uuid not null references auth.users (id) on delete cascade,
  fit_score smallint not null check (fit_score between 0 and 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  visible_from timestamptz not null,
  visible_until timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (run_id, phase, user_id, candidate_user_id),
  check (user_id <> candidate_user_id),
  check (visible_until > visible_from)
);

create index if not exists ideal_recommendation_holding_user_visibility_idx
  on public.ideal_recommendation_holding (user_id, visible_from, visible_until);

create table if not exists public.ideal_recommendations (
  user_id uuid not null references auth.users (id) on delete cascade,
  candidate_user_id uuid not null references auth.users (id) on delete cascade,
  run_id uuid not null references public.ideal_recommendation_runs (id) on delete cascade,
  user_fit_score smallint not null check (user_fit_score between 70 and 100),
  candidate_fit_score smallint not null check (candidate_fit_score between 70 and 100),
  created_at timestamptz not null default now(),
  primary key (user_id, candidate_user_id),
  check (user_id <> candidate_user_id)
);

create index if not exists ideal_recommendations_candidate_user_id_idx
  on public.ideal_recommendations (candidate_user_id);

alter table public.ideal_recommendation_runs enable row level security;
alter table public.ideal_recommendation_holding enable row level security;
alter table public.ideal_recommendations enable row level security;

revoke all on table public.ideal_recommendation_runs
  from public, anon, authenticated;
revoke all on table public.ideal_recommendation_holding
  from public, anon, authenticated;
revoke all on table public.ideal_recommendations
  from public, anon, authenticated;

grant select on table public.ideal_recommendation_holding to authenticated;
grant select on table public.ideal_recommendations to authenticated;

create policy "Users can read their visible holding results"
  on public.ideal_recommendation_holding
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and visible_from <= now()
    and visible_until > now()
  );

create policy "Users can read their recommendations"
  on public.ideal_recommendations
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.store_ideal_recommendation_holding(
  p_run_id uuid,
  p_phase text,
  p_user_gender text,
  p_candidate_gender text,
  p_visible_from timestamptz,
  p_visible_until timestamptz
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.ideal_recommendation_holding (
    run_id,
    phase,
    user_id,
    candidate_user_id,
    fit_score,
    score_breakdown,
    visible_from,
    visible_until
  )
  select
    p_run_id,
    p_phase,
    scores.user_id,
    scores.candidate_user_id,
    scores.fit_score,
    scores.score_breakdown,
    p_visible_from,
    p_visible_until
  from public.questionnaire_fit_scores as scores
  join public.onboarding_profiles as user_profile
    on user_profile.user_id = scores.user_id
  join public.onboarding_profiles as candidate_profile
    on candidate_profile.user_id = scores.candidate_user_id
  where lower(user_profile.gender) = p_user_gender
    and lower(candidate_profile.gender) = p_candidate_gender
    and user_profile.questionnaire_complete is true
    and candidate_profile.questionnaire_complete is true
    and scores.fit_score >= 70
    and not exists (
      select 1
      from public.ideal_recommendations as existing
      where existing.user_id = scores.user_id
    )
  on conflict (run_id, phase, user_id, candidate_user_id) do update
    set fit_score = excluded.fit_score,
        score_breakdown = excluded.score_breakdown,
        visible_from = excluded.visible_from,
        visible_until = excluded.visible_until;
$$;

create or replace function public.finalize_ideal_recommendation_run(p_run_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  with mutual_pairs as (
    select
      male.user_id as male_user_id,
      male.candidate_user_id as female_user_id,
      male.fit_score as male_fit_score,
      female.fit_score as female_fit_score
    from public.ideal_recommendation_holding as male
    join public.ideal_recommendation_holding as female
      on female.run_id = male.run_id
     and female.phase = 'female_search'
     and female.user_id = male.candidate_user_id
     and female.candidate_user_id = male.user_id
    where male.run_id = p_run_id
      and male.phase = 'male_search'
      and male.fit_score >= 70
      and female.fit_score >= 70
  ),
  saved_recommendations as (
    insert into public.ideal_recommendations (
      user_id,
      candidate_user_id,
      run_id,
      user_fit_score,
      candidate_fit_score
    )
    select
      pair.male_user_id,
      pair.female_user_id,
      p_run_id,
      pair.male_fit_score,
      pair.female_fit_score
    from mutual_pairs as pair
    on conflict (user_id, candidate_user_id) do nothing
    returning user_id
  )
  insert into public.ideal_recommendations (
    user_id,
    candidate_user_id,
    run_id,
    user_fit_score,
    candidate_fit_score
  )
  select
    pair.female_user_id,
    pair.male_user_id,
    p_run_id,
    pair.female_fit_score,
    pair.male_fit_score
  from mutual_pairs as pair
  on conflict (user_id, candidate_user_id) do nothing;
$$;

create or replace function public.process_ideal_recommendation_cycle()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz;
  v_local_now timestamp;
  v_run public.ideal_recommendation_runs%rowtype;
  v_run_id uuid;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('public.process_ideal_recommendation_cycle')
  );
  v_now := clock_timestamp();
  v_local_now := v_now at time zone 'Africa/Lagos';

  for v_run in
    select *
    from public.ideal_recommendation_runs
    where status <> 'completed'
      and phase_ends_at <= v_now
    order by phase_ends_at
    for update
  loop
    if v_run.status = 'male_holding' then
      perform public.store_ideal_recommendation_holding(
        v_run.id,
        'female_search',
        'female',
        'male',
        v_now,
        v_now + interval '48 hours'
      );

      update public.ideal_recommendation_runs
      set status = 'female_holding',
          phase_started_at = v_now,
          phase_ends_at = v_now + interval '48 hours'
      where id = v_run.id;
    elsif v_run.status = 'female_holding' then
      perform public.finalize_ideal_recommendation_run(v_run.id);

      update public.ideal_recommendation_runs
      set status = 'completed',
          completed_at = v_now
      where id = v_run.id;
    end if;
  end loop;

  if extract(isodow from v_local_now) = 3
     and v_local_now::time >= time '08:00' then
    insert into public.ideal_recommendation_runs (
      run_date,
      status,
      phase_started_at,
      phase_ends_at
    )
    values (
      v_local_now::date,
      'male_holding',
      v_now,
      v_now + interval '48 hours'
    )
    on conflict (run_date) do nothing
    returning id into v_run_id;

    if v_run_id is not null then
      perform public.store_ideal_recommendation_holding(
        v_run_id,
        'male_search',
        'male',
        'female',
        v_now,
        v_now + interval '96 hours'
      );
    end if;
  end if;
end;
$$;

revoke all on function public.store_ideal_recommendation_holding(
  uuid, text, text, text, timestamptz, timestamptz
) from public, anon, authenticated;
revoke all on function public.finalize_ideal_recommendation_run(uuid)
  from public, anon, authenticated;
revoke all on function public.process_ideal_recommendation_cycle()
  from public, anon, authenticated;

do $$
declare
  v_job_id bigint;
begin
  select jobid
    into v_job_id
    from cron.job
   where jobname = 'weekly-ideal-recommendations';

  if v_job_id is not null then
    perform cron.unschedule(v_job_id);
  end if;

  perform cron.schedule(
    'weekly-ideal-recommendations',
    '0 * * * *',
    'select public.process_ideal_recommendation_cycle();'
  );
end;
$$;
