begin;

create table public.referral_signups (
  invited_user_id uuid primary key references auth.users(id) on delete cascade,
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check (invited_user_id <> referrer_user_id)
);
create index referral_signups_referrer_idx on public.referral_signups(referrer_user_id);
alter table public.referral_signups enable row level security;
revoke all on public.referral_signups from public, anon, authenticated;

create function public.capture_referral_signup()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_code text := new.raw_user_meta_data ->> 'referral_id';
begin
  if v_code ~ '^[0-9]{3,19}$' then
    insert into public.referral_signups (invited_user_id, referrer_user_id)
    select new.id, r.user_id from public.referral_ids r
    where r.referral_number::text = pg_catalog.ltrim(v_code, '0') and r.user_id <> new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.capture_referral_signup() from public, anon, authenticated;
create trigger capture_referral_after_signup
after insert on auth.users for each row execute function public.capture_referral_signup();

create function public.referral_reward_cycle(p_at timestamptz)
returns date language sql stable set search_path = ''
as $$
  select (pg_catalog.date_trunc('month', p_at at time zone 'Africa/Lagos')
    + case when extract(day from p_at at time zone 'Africa/Lagos') >= 30
      then interval '1 month' else interval '0 months' end)::date
$$;
revoke all on function public.referral_reward_cycle(timestamptz) from public, anon, authenticated;

create function public.get_my_sandbox_referral_rewards()
returns table (
  invited_users bigint, verified_users bigint, cycle_start date,
  exclusive_count bigint, premium_count bigint, level_unlocked integer, reward_naira bigint
)
language sql stable security definer set search_path = ''
as $$
  with my_referrals as (
    select invited_user_id from public.referral_signups where referrer_user_id = (select auth.uid())
  ), counts as (
    select count(*) as invited,
      count(v.user_id) as verified
    from my_referrals r left join public.sandbox_identity_verifications v on v.user_id = r.invited_user_id
  ), first_qualifying_payment as (
    select distinct on (r.invited_user_id) p.plan_name, greatest(p.paid_at, v.verified_at) as qualified_at
    from my_referrals r
    join public.sandbox_identity_verifications v on v.user_id = r.invited_user_id
    join public.paystack_test_payments p on p.user_id = r.invited_user_id
    where p.status = 'success' and p.paid_at is not null
      and ((p.plan_name = 'Exclusive Plan' and p.amount_kobo >= 2000000)
        or (p.plan_name = 'Premium Plan' and p.amount_kobo >= 1000000))
    order by r.invited_user_id, greatest(p.paid_at, v.verified_at), p.paid_at, p.reference
  ), current_cycle as (
    select public.referral_reward_cycle(now()) as cycle
  ), eligible as (
    select count(*) filter (where q.plan_name = 'Exclusive Plan') as exclusive,
      count(*) filter (where q.plan_name = 'Premium Plan') as premium
    from first_qualifying_payment q cross join current_cycle c
    where public.referral_reward_cycle(q.qualified_at) = c.cycle
  ), result as (
    select c.invited, c.verified, cycle.cycle, e.exclusive, e.premium,
      case when e.exclusive >= 9 or e.premium >= 18 then 4
        when e.exclusive >= 6 or e.premium >= 12 then 3
        when e.exclusive >= 3 or e.premium >= 6 then 2 else 1 end as level
    from counts c cross join current_cycle cycle cross join eligible e
  )
  select invited, verified, cycle, exclusive, premium, level,
    case when level = 4 then 60000 + (greatest(exclusive - 9, 0) / 3) * 20000
      when level = 3 then 40000 when level = 2 then 20000 else 0 end::bigint
  from result;
$$;
revoke all on function public.get_my_sandbox_referral_rewards() from public, anon;
grant execute on function public.get_my_sandbox_referral_rewards() to authenticated;

commit;
