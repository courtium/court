create table if not exists public.questionnaire_fit_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  candidate_user_id uuid not null references auth.users (id) on delete cascade,
  fit_score smallint not null check (fit_score between 0 and 100),
  score_breakdown jsonb not null default '{}'::jsonb,
  calculated_at timestamptz not null default now(),
  primary key (user_id, candidate_user_id),
  check (user_id <> candidate_user_id)
);

create index if not exists questionnaire_fit_scores_candidate_user_id_idx
  on public.questionnaire_fit_scores (candidate_user_id);

alter table public.questionnaire_fit_scores enable row level security;

revoke all on table public.questionnaire_fit_scores from public, anon, authenticated;
grant select on table public.questionnaire_fit_scores to authenticated;

create policy "Users can read their outgoing fit scores"
  on public.questionnaire_fit_scores
  for select
  to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.calculate_questionnaire_fit_score(
  p_user_profile public.onboarding_profiles,
  p_candidate_profile public.onboarding_profiles
)
returns table (
  fit_score smallint,
  score_breakdown jsonb
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user_answers jsonb := coalesce(p_user_profile.additional_answers, '{}'::jsonb);
  v_candidate_answers jsonb := coalesce(p_candidate_profile.additional_answers, '{}'::jsonb);
  v_candidate_age integer;
  v_candidate_children integer := 0;
  v_user_child_limit integer;
  v_religion numeric := 0;
  v_religion_preference numeric := 0;
  v_preferred_age numeric := 0;
  v_partner_children numeric := 0;
  v_more_children numeric := 0;
  v_body_size numeric := 0;
  v_body_type_preference numeric := 0;
  v_height numeric := 0;
  v_height_preference numeric := 0;
  v_emotional_availability numeric := 0;
  v_raw_total numeric;
begin
  if p_candidate_profile.date_of_birth is not null then
    v_candidate_age := extract(
      year from age(current_date, p_candidate_profile.date_of_birth::date)
    )::integer;
  end if;

  v_candidate_children := case v_candidate_answers ->> 'childrenCount'
    when '1' then 1
    when '2' then 2
    when '3+' then 3
    else 0
  end;
  v_user_child_limit := case v_user_answers ->> 'partnerChildrenMaximum'
    when '1' then 1
    when '2' then 2
    when '3+' then 3
    else null
  end;

  if p_user_profile.religion is not null
     and p_user_profile.religion = p_candidate_profile.religion then
    v_religion := 10;
  end if;

  if p_user_profile.partner_religion_preference in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_religion_preference := 10;
  elsif p_user_profile.partner_religion_preference = 'Yes' then
    v_religion_preference := 5;
    if p_user_profile.preferred_partner_religion = p_candidate_profile.religion then
      v_religion_preference := v_religion_preference + 5;
    end if;
  end if;

  if p_user_profile.preferred_partner_age_range = 'I am indifferent' then
    v_preferred_age := 10;
  elsif v_candidate_age is not null
        and p_user_profile.preferred_partner_age_range = '27-32'
        and v_candidate_age between 27 and 32 then
    v_preferred_age := 10;
  elsif v_candidate_age is not null
        and p_user_profile.preferred_partner_age_range = '33-38'
        and v_candidate_age between 33 and 38 then
    v_preferred_age := 10;
  elsif v_candidate_age is not null
        and p_user_profile.preferred_partner_age_range = '38+'
        and v_candidate_age >= 38 then
    v_preferred_age := 10;
  end if;

  if v_user_answers ->> 'partnerChildren' = 'No' then
    if v_candidate_children = 0 then
      v_partner_children := 10;
    end if;
  elsif v_user_answers ->> 'partnerChildren' in ('Yes', 'Depending on how many') then
    v_partner_children := 5;
    if v_user_child_limit is not null and v_candidate_children <= v_user_child_limit then
      v_partner_children := v_partner_children + 5;
    end if;
  end if;

  if v_user_answers ->> 'moreChildren' is not null
     and v_user_answers ->> 'moreChildren' = v_candidate_answers ->> 'moreChildren' then
    v_more_children := 10;
  end if;

  if v_user_answers ->> 'bodySizeNeckToWaist' is not null
     and v_user_answers ->> 'bodySizeNeckToWaist' = v_candidate_answers ->> 'bodySizeNeckToWaist' then
    v_body_size := v_body_size + 10;
  end if;
  if v_user_answers ->> 'bodySizeWaistToAnkle' is not null
     and v_user_answers ->> 'bodySizeWaistToAnkle' = v_candidate_answers ->> 'bodySizeWaistToAnkle' then
    v_body_size := v_body_size + 10;
  end if;

  if v_user_answers ->> 'bodyTypePreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_body_type_preference := 10;
  elsif v_user_answers ->> 'bodyTypePreference' = 'Yes' then
    v_body_type_preference := 5;
    if v_user_answers ->> 'preferredBodySizeNeckToWaist' =
       v_candidate_answers ->> 'bodySizeNeckToWaist' then
      v_body_type_preference := v_body_type_preference + 2;
    end if;
    if v_user_answers ->> 'preferredBodySizeWaistToAnkle' =
       v_candidate_answers ->> 'bodySizeWaistToAnkle' then
      v_body_type_preference := v_body_type_preference + 3;
    end if;
  end if;

  if v_user_answers ->> 'height' is not null
     and v_user_answers ->> 'height' = v_candidate_answers ->> 'height' then
    v_height := 10;
  end if;

  if v_user_answers ->> 'heightPreference' in ('No', 'I’m Indifferent', 'I''m Indifferent') then
    v_height_preference := 10;
  elsif v_user_answers ->> 'heightPreference' = 'Yes' then
    v_height_preference := 5;
    if v_user_answers ->> 'preferredPartnerHeight' =
       v_candidate_answers ->> 'height' then
      v_height_preference := v_height_preference + 5;
    end if;
  end if;

  v_emotional_availability := case v_candidate_answers ->> 'emotionalAvailability'
    when 'Yes' then 10
    when 'I can try to' then 5
    else 0
  end;

  v_raw_total :=
    v_religion +
    v_religion_preference +
    v_preferred_age +
    v_partner_children +
    v_more_children +
    v_body_size +
    v_body_type_preference +
    v_height +
    v_height_preference +
    v_emotional_availability;

  return query
  select
    round(v_raw_total * 100 / 110)::smallint,
    jsonb_build_object(
      'religion', round(v_religion * 100 / 110, 2),
      'religion_preference', round(v_religion_preference * 100 / 110, 2),
      'preferred_age', round(v_preferred_age * 100 / 110, 2),
      'partner_children', round(v_partner_children * 100 / 110, 2),
      'more_children', round(v_more_children * 100 / 110, 2),
      'body_size', round(v_body_size * 100 / 110, 2),
      'body_type_preference', round(v_body_type_preference * 100 / 110, 2),
      'height', round(v_height * 100 / 110, 2),
      'height_preference', round(v_height_preference * 100 / 110, 2),
      'emotional_availability', round(v_emotional_availability * 100 / 110, 2)
    );
end;
$$;

create or replace function public.refresh_questionnaire_fit_scores(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user public.onboarding_profiles%rowtype;
  v_candidate public.onboarding_profiles%rowtype;
  v_score smallint;
  v_breakdown jsonb;
begin
  select *
    into v_user
    from public.onboarding_profiles
   where user_id = p_user_id
     and questionnaire_complete is true;

  if not found then
    return;
  end if;

  for v_candidate in
    select *
      from public.onboarding_profiles
     where questionnaire_complete is true
       and user_id <> p_user_id
  loop
    select s.fit_score, s.score_breakdown
      into v_score, v_breakdown
      from public.calculate_questionnaire_fit_score(v_user, v_candidate) as s;

    insert into public.questionnaire_fit_scores (
      user_id, candidate_user_id, fit_score, score_breakdown, calculated_at
    )
    values (
      p_user_id, v_candidate.user_id, v_score, v_breakdown, now()
    )
    on conflict (user_id, candidate_user_id) do update
      set fit_score = excluded.fit_score,
          score_breakdown = excluded.score_breakdown,
          calculated_at = excluded.calculated_at;

    select s.fit_score, s.score_breakdown
      into v_score, v_breakdown
      from public.calculate_questionnaire_fit_score(v_candidate, v_user) as s;

    insert into public.questionnaire_fit_scores (
      user_id, candidate_user_id, fit_score, score_breakdown, calculated_at
    )
    values (
      v_candidate.user_id, p_user_id, v_score, v_breakdown, now()
    )
    on conflict (user_id, candidate_user_id) do update
      set fit_score = excluded.fit_score,
          score_breakdown = excluded.score_breakdown,
          calculated_at = excluded.calculated_at;
  end loop;
end;
$$;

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
     where user_id = new.user_id
        or candidate_user_id = new.user_id;
  end if;
  return new;
end;
$$;

revoke all on function public.calculate_questionnaire_fit_score(
  public.onboarding_profiles, public.onboarding_profiles
) from public, anon, authenticated;
revoke all on function public.refresh_questionnaire_fit_scores(uuid)
  from public, anon, authenticated;
revoke all on function public.refresh_questionnaire_fit_scores_after_profile_change()
  from public, anon, authenticated;

create trigger refresh_questionnaire_fit_scores_after_profile_change
  after insert or update of
    questionnaire_complete,
    date_of_birth,
    religion,
    partner_religion_preference,
    preferred_partner_religion,
    preferred_partner_age_range,
    additional_answers
  on public.onboarding_profiles
  for each row
  execute function public.refresh_questionnaire_fit_scores_after_profile_change();

do $$
declare
  v_user_id uuid;
begin
  for v_user_id in
    select user_id
      from public.onboarding_profiles
     where questionnaire_complete is true
  loop
    perform public.refresh_questionnaire_fit_scores(v_user_id);
  end loop;
end;
$$;
