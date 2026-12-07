begin;

-- Sandbox results are deliberately separate from any future live verification.
create table public.sandbox_identity_verifications (
  user_id uuid primary key references auth.users(id) on delete cascade,
  verified_at timestamptz not null default now()
);
alter table public.sandbox_identity_verifications enable row level security;
revoke all on public.sandbox_identity_verifications from public, anon, authenticated;
grant select on public.sandbox_identity_verifications to authenticated;
grant select, insert on public.sandbox_identity_verifications to service_role;
create policy "Users can read their own sandbox verification"
  on public.sandbox_identity_verifications for select to authenticated
  using (user_id = (select auth.uid()));

create table public.sandbox_nin_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 1
);
alter table public.sandbox_nin_attempts enable row level security;
revoke all on public.sandbox_nin_attempts from public, anon, authenticated;

create function public.reserve_sandbox_nin_attempt(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_attempts integer;
begin
  insert into public.sandbox_nin_attempts (user_id) values (p_user_id)
  on conflict (user_id) do update
    set window_started_at = case when sandbox_nin_attempts.window_started_at <= now() - interval '15 minutes'
                                 then now() else sandbox_nin_attempts.window_started_at end,
        attempts = case when sandbox_nin_attempts.window_started_at <= now() - interval '15 minutes'
                        then 1 else sandbox_nin_attempts.attempts + 1 end
  returning attempts into v_attempts;
  return v_attempts <= 5;
end;
$$;
revoke all on function public.reserve_sandbox_nin_attempt(uuid) from public, anon, authenticated;
grant execute on function public.reserve_sandbox_nin_attempt(uuid) to service_role;

create function public.save_sandbox_nin_verification(
  p_user_id uuid, p_first_name text, p_surname text, p_gender text, p_date_of_birth text
)
returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.onboarding_profiles
   where user_id = p_user_id and first_name = p_first_name and surname = p_surname
     and gender = p_gender and date_of_birth::text = p_date_of_birth
   for update;
  if not found then return false; end if;
  insert into public.sandbox_identity_verifications (user_id) values (p_user_id)
  on conflict (user_id) do nothing;
  return true;
end;
$$;
revoke all on function public.save_sandbox_nin_verification(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.save_sandbox_nin_verification(uuid, text, text, text, text) to service_role;

alter function public.get_my_ideal_recommendations() rename to get_my_ideal_recommendations_unverified;
revoke all on function public.get_my_ideal_recommendations_unverified() from public, anon, authenticated;

create function public.get_my_recommendation_count()
returns bigint language sql stable security definer set search_path = ''
as $$
  select count(*) from public.get_my_ideal_recommendations_unverified() r
  join public.onboarding_profiles u on u.user_id = (select auth.uid())
  where (lower(u.gender) = 'male' and r.status = 'new')
     or (lower(u.gender) = 'female' and r.status = 'invited');
$$;
revoke all on function public.get_my_recommendation_count() from public, anon;
grant execute on function public.get_my_recommendation_count() to authenticated;

create function public.get_my_ideal_recommendations()
returns table (
  candidate_user_id uuid, first_name text, surname text, gender text,
  profile_photo_url text, location_state text, location_lga text,
  origin_state text, origin_lga text, religion text,
  partner_religion_preference text, preferred_partner_religion text,
  preferred_partner_age_range text, additional_answers jsonb,
  user_fit_score smallint, candidate_fit_score smallint, status text, age integer
)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.sandbox_identity_verifications where user_id = (select auth.uid())) then
    raise exception 'Identity verification is required to view recommendations';
  end if;
  return query select * from public.get_my_ideal_recommendations_unverified();
end;
$$;
revoke all on function public.get_my_ideal_recommendations() from public, anon;
grant execute on function public.get_my_ideal_recommendations() to authenticated;

commit;
