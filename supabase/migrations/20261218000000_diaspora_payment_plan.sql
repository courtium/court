begin;

alter table public.paystack_test_payments
  drop constraint if exists paystack_test_payments_plan_name_check;
alter table public.paystack_test_payments
  add constraint paystack_test_payments_plan_name_check
  check (plan_name in ('Premium Plan', 'Exclusive Plan', 'Diaspora Plan'));

create or replace function public.get_my_sandbox_referral_rewards()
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
      and (
        (p.plan_name = 'Premium Plan' and p.amount_kobo >= 1000000)
        or (p.plan_name = 'Exclusive Plan' and p.amount_kobo >= 2000000)
        or (p.plan_name = 'Diaspora Plan' and p.amount_kobo >= 3000000)
      )
    order by r.invited_user_id, greatest(p.paid_at, v.verified_at), p.paid_at, p.reference
  ), current_cycle as (
    select public.referral_reward_cycle(now()) as cycle
  ), eligible as (
    select count(*) filter (where q.plan_name in ('Exclusive Plan', 'Diaspora Plan')) as exclusive,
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

commit;
