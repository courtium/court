begin;

create table public.paystack_test_payments (
  reference uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  plan_name text not null check (plan_name in ('Premium Plan', 'Exclusive Plan')),
  amount_kobo integer not null check (amount_kobo > 0),
  billing_email text not null,
  status text not null default 'pending' check (status in ('pending', 'success', 'failed')),
  checkout_url text,
  paid_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index paystack_test_one_pending_per_user on public.paystack_test_payments(user_id)
  where status = 'pending';
alter table public.paystack_test_payments enable row level security;
revoke all on public.paystack_test_payments from public, anon, authenticated;
grant select, insert, update on public.paystack_test_payments to service_role;

create function public.confirm_paystack_test_payment(p_reference uuid, p_paid_at timestamptz)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_payment public.paystack_test_payments%rowtype;
begin
  if p_paid_at is null then raise exception 'Payment timestamp required'; end if;
  select * into v_payment from public.paystack_test_payments where reference = p_reference for update;
  if not found then return false; end if;
  if v_payment.status = 'success' then return true; end if;
  if v_payment.status <> 'pending' then return false; end if;
  update public.paystack_test_payments set status = 'success', paid_at = p_paid_at,
    expires_at = p_paid_at + interval '1 year' where reference = p_reference;
  return true;
end;
$$;
revoke all on function public.confirm_paystack_test_payment(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.confirm_paystack_test_payment(uuid, timestamptz) to service_role;

commit;
