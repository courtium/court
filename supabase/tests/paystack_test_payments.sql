begin;

do $$
declare
  u uuid := gen_random_uuid();
  first_reference uuid := gen_random_uuid();
  second_reference uuid := gen_random_uuid();
  diaspora_reference uuid := gen_random_uuid();
  paid_time timestamptz := '2026-12-01 10:00:00+00';
begin
  if has_table_privilege('authenticated', 'public.paystack_test_payments', 'select')
     or has_function_privilege('authenticated', 'public.confirm_paystack_test_payment(uuid,timestamptz)', 'execute') then
    raise exception 'Test payment state is writable or readable by clients';
  end if;
  insert into auth.users (id, aud, role, email)
    values (u, 'authenticated', 'authenticated', u::text || '@example.test');
  insert into public.paystack_test_payments(reference, user_id, plan_name, amount_kobo, billing_email)
    values (first_reference, u, 'Premium Plan', 500000, 'member@example.test');
  begin
    insert into public.paystack_test_payments(reference, user_id, plan_name, amount_kobo, billing_email)
      values (second_reference, u, 'Premium Plan', 500000, 'member@example.test');
    raise exception 'Multiple pending payments were allowed';
  exception when unique_violation then null;
  end;
  if not public.confirm_paystack_test_payment(first_reference, paid_time)
     or not public.confirm_paystack_test_payment(first_reference, paid_time + interval '1 day') then
    raise exception 'Payment confirmation should be idempotent';
  end if;
  if not exists (select 1 from public.paystack_test_payments
    where reference = first_reference and paid_at = paid_time and expires_at = paid_time + interval '1 year') then
    raise exception 'Payment expiry was not one year from payment';
  end if;
  insert into public.paystack_test_payments(reference, user_id, plan_name, amount_kobo, billing_email, status)
    values (second_reference, u, 'Premium Plan', 500000, 'member@example.test', 'failed');
  if public.confirm_paystack_test_payment(second_reference, paid_time) then
    raise exception 'Failed payment was confirmed';
  end if;
  insert into public.paystack_test_payments(reference, user_id, plan_name, amount_kobo, billing_email)
    values (diaspora_reference, u, 'Diaspora Plan', 3000000, 'member@example.test');
  if not exists (
    select 1 from public.paystack_test_payments
    where reference = diaspora_reference and plan_name = 'Diaspora Plan' and amount_kobo = 3000000
  ) then
    raise exception 'Diaspora payment was not stored';
  end if;
end;
$$;
rollback;
