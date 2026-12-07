begin;

create function public.get_my_sandbox_verified_recommendations()
returns table (candidate_user_id uuid)
language sql stable security definer set search_path = ''
as $$
  select recommendation.candidate_user_id
  from public.get_my_ideal_recommendations() recommendation
  join public.sandbox_identity_verifications verification
    on verification.user_id = recommendation.candidate_user_id;
$$;

revoke all on function public.get_my_sandbox_verified_recommendations() from public, anon;
grant execute on function public.get_my_sandbox_verified_recommendations() to authenticated;

commit;
