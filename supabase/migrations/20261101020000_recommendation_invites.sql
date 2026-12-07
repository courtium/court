alter table public.ideal_recommendations
  add column if not exists status text not null default 'new'
  check (status in ('new', 'invited', 'accepted'));

drop policy if exists "Users can read their recommendations"
  on public.ideal_recommendations;

create policy "Users can read visible recommendations"
  on public.ideal_recommendations
  for select
  to authenticated
  using (
    user_id = (select auth.uid())
    and (
      (
        status in ('new', 'invited', 'accepted')
        and exists (
          select 1
          from public.onboarding_profiles as current_user_profile
          where current_user_profile.user_id = (select auth.uid())
            and lower(current_user_profile.gender) = 'male'
        )
      )
      or (
        status in ('invited', 'accepted')
        and exists (
          select 1
          from public.onboarding_profiles as current_user_profile
          where current_user_profile.user_id = (select auth.uid())
            and lower(current_user_profile.gender) = 'female'
        )
      )
    )
  );

create or replace function public.get_my_ideal_recommendations()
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
  status text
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
    recommendation.status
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

create or replace function public.process_ideal_recommendation_action(
  p_action text,
  p_actor_user_id uuid,
  p_candidate_user_id uuid
)
returns table (
  action_performed boolean,
  notification_email text,
  notification_first_name text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_gender text;
  v_candidate_gender text;
  v_status text;
  v_email text;
  v_first_name text;
begin
  select lower(gender)
    into v_actor_gender
    from public.onboarding_profiles
   where user_id = p_actor_user_id
     and questionnaire_complete is true;

  select lower(gender)
    into v_candidate_gender
    from public.onboarding_profiles
   where user_id = p_candidate_user_id
     and questionnaire_complete is true;

  if v_actor_gender is null or v_candidate_gender is null then
    raise exception 'Completed user profiles are required';
  end if;

  if p_action = 'invite' then
    if v_actor_gender <> 'male' or v_candidate_gender <> 'female' then
      raise exception 'Only male users can send an invite to a female recommendation';
    end if;

    select status
      into v_status
      from public.ideal_recommendations
     where user_id = p_actor_user_id
       and candidate_user_id = p_candidate_user_id
     for update;

    if not found or v_status not in ('new', 'invited') then
      raise exception 'This recommendation is no longer available';
    end if;

    if v_status = 'invited' then
      return query select false, null::text, null::text;
      return;
    end if;

    select au.email, actor.first_name
      into v_email, v_first_name
      from auth.users as au
      join public.onboarding_profiles as actor
        on actor.user_id = p_actor_user_id
     where au.id = p_candidate_user_id;

    if v_email is null then
      raise exception 'The recipient email address is unavailable';
    end if;

    update public.ideal_recommendations
       set status = 'invited'
     where (user_id = p_actor_user_id and candidate_user_id = p_candidate_user_id)
        or (user_id = p_candidate_user_id and candidate_user_id = p_actor_user_id);

    return query select true, v_email, v_first_name;
    return;
  end if;

  if p_action = 'not_interested' then
    if v_actor_gender <> 'male' or v_candidate_gender <> 'female' then
      raise exception 'Only male users can dismiss a female recommendation';
    end if;

    delete from public.ideal_recommendations
     where (user_id = p_actor_user_id and candidate_user_id = p_candidate_user_id)
        or (user_id = p_candidate_user_id and candidate_user_id = p_actor_user_id);

    return query select found, null::text, null::text;
    return;
  end if;

  if p_action = 'accept' or p_action = 'decline' then
    if v_actor_gender <> 'female' or v_candidate_gender <> 'male' then
      raise exception 'Only female users can respond to a male invite';
    end if;

    select status
      into v_status
      from public.ideal_recommendations
     where user_id = p_actor_user_id
       and candidate_user_id = p_candidate_user_id
     for update;

    if not found or v_status <> 'invited' then
      raise exception 'This invite is no longer available';
    end if;

    if p_action = 'accept' then
      update public.ideal_recommendations
         set status = 'accepted'
       where (user_id = p_actor_user_id and candidate_user_id = p_candidate_user_id)
          or (user_id = p_candidate_user_id and candidate_user_id = p_actor_user_id);

      return query select true, null::text, null::text;
      return;
    end if;

    select au.email, actor.first_name
      into v_email, v_first_name
      from auth.users as au
      join public.onboarding_profiles as actor
        on actor.user_id = p_actor_user_id
     where au.id = p_candidate_user_id;

    if v_email is null then
      raise exception 'The sender email address is unavailable';
    end if;

    delete from public.ideal_recommendations
     where (user_id = p_actor_user_id and candidate_user_id = p_candidate_user_id)
        or (user_id = p_candidate_user_id and candidate_user_id = p_actor_user_id);

    return query select true, v_email, v_first_name;
    return;
  end if;

  raise exception 'Unsupported recommendation action';
end;
$$;

revoke all on function public.get_my_ideal_recommendations()
  from public, anon;
grant execute on function public.get_my_ideal_recommendations()
  to authenticated;

revoke all on function public.process_ideal_recommendation_action(text, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.process_ideal_recommendation_action(text, uuid, uuid)
  to service_role;
