begin;

create table public.date_push_config (
  id boolean primary key default true check (id),
  vapid_public_key text not null
);
create table public.date_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth_key text not null,
  updated_at timestamptz not null default now()
);
create table public.date_push_reminders (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.date_bookings(id) on delete cascade,
  subscription_id uuid not null references public.date_push_subscriptions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'sending', 'sent', 'failed')),
  attempts integer not null default 0,
  claimed_at timestamptz,
  claim_id uuid,
  last_error text,
  sent_at timestamptz,
  unique (booking_id, subscription_id)
);
alter table public.date_push_config enable row level security;
alter table public.date_push_subscriptions enable row level security;
alter table public.date_push_reminders enable row level security;
revoke all on public.date_push_config, public.date_push_subscriptions, public.date_push_reminders from public, anon, authenticated;

create function public.get_date_push_public_key()
returns text language sql stable security definer set search_path = ''
as $$
  select vapid_public_key from public.date_push_config
   where id and auth.uid() is not null
     and exists (select 1 from cron.job where jobname = 'courtium-date-push-reminders' and active)
     and coalesce(position('extensions.http(' in
       pg_get_functiondef(to_regprocedure('public.dispatch_date_push_reminders()'))) > 0, false)
$$;

create function public.save_date_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Sign in to enable notifications'; end if;
  if p_endpoint is null or length(p_endpoint) > 2048
     or p_endpoint !~ '^https://(fcm[.]googleapis[.]com|updates[.]push[.]services[.]mozilla[.]com|[a-z0-9-]+([.][a-z0-9-]+)*[.]push[.]apple[.]com|[a-z0-9-]+([.][a-z0-9-]+)*[.]notify[.]windows[.]com)/[^[:space:]#]+$'
     or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{87}$'
     or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then
    raise exception 'Invalid push subscription';
  end if;
  insert into public.date_push_subscriptions(user_id, endpoint, p256dh, auth_key)
  values(auth.uid(), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, updated_at = now()
    where date_push_subscriptions.p256dh = excluded.p256dh
      and date_push_subscriptions.auth_key = excluded.auth_key;
  if not found then raise exception 'This push subscription belongs to another device'; end if;
end;
$$;

create function public.remove_date_push_subscription(p_endpoint text)
returns void language sql security definer set search_path = ''
as $$ delete from public.date_push_subscriptions where user_id = auth.uid() and endpoint = p_endpoint $$;

create function public.has_date_push_subscription(p_endpoint text)
returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.date_push_subscriptions where user_id = auth.uid() and endpoint = p_endpoint) $$;

create function public.date_push_reminder_due(b public.date_bookings)
returns boolean language sql stable set search_path = ''
as $$
  select ((now() at time zone 'Africa/Lagos')::time - time '00:00')
    >= least(interval '8 hours', greatest(interval '0 hours',
      coalesce(b.proposed_times[array_position(b.proposed_dates, b.confirmed_date)]
        - time '00:00' - interval '2 hours', interval '8 hours')))
$$;

create function public.authorize_date_push_job(p_secret text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_secret is not null and length(p_secret) = 64
     and exists (select 1 from vault.decrypted_secrets
                 where name = 'courtium_date_push_job_secret' and decrypted_secret = p_secret)
$$;

create function public.ensure_date_push_vapid(p_public_key text, p_private_key text)
returns table (public_key text, private_key text)
language plpgsql security definer set search_path = ''
as $$
declare existing_public text; existing_private text;
begin
  perform pg_advisory_xact_lock(hashtext('courtium-date-push-vapid'));
  select c.vapid_public_key into existing_public from public.date_push_config c where c.id;
  select s.decrypted_secret into existing_private from vault.decrypted_secrets s where s.name = 'courtium_date_push_vapid_private';
  if existing_public is null and existing_private is null then
    if p_public_key is null or p_public_key !~ '^[A-Za-z0-9_-]{87}$'
       or p_private_key is null or p_private_key !~ '^[A-Za-z0-9_-]{43}$' then
      raise exception 'Invalid VAPID key pair';
    end if;
    perform vault.create_secret(p_private_key, 'courtium_date_push_vapid_private');
    insert into public.date_push_config(id, vapid_public_key) values(true, p_public_key);
    existing_public := p_public_key;
    existing_private := p_private_key;
  elsif existing_public is null or existing_private is null then
    raise exception 'VAPID configuration is incomplete';
  end if;
  return query select existing_public, existing_private;
end;
$$;

create function public.claim_date_push_reminders()
returns table (reminder_id uuid, claim_id uuid, endpoint text, p256dh text, auth_key text)
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.date_push_reminders(booking_id, subscription_id, user_id)
  select b.id, s.id, s.user_id
    from public.date_bookings b
    join public.date_push_subscriptions s on s.user_id in (b.female_user_id, b.male_user_id)
   where b.status = 'confirmed'
     and b.confirmed_date = (now() at time zone 'Africa/Lagos')::date
     and public.date_push_reminder_due(b)
  on conflict (booking_id, subscription_id) do nothing;
  return query
  with eligible as (
    select r.id from public.date_push_reminders r
    join public.date_bookings b on b.id = r.booking_id
    join public.date_push_subscriptions s on s.id = r.subscription_id and s.user_id = r.user_id
    where b.status = 'confirmed'
      and b.confirmed_date = (now() at time zone 'Africa/Lagos')::date
      and public.date_push_reminder_due(b)
      and r.attempts < 5
      and (r.status = 'pending'
        or (r.status = 'failed' and r.claimed_at < now() - interval '10 minutes')
        or (r.status = 'sending' and r.claimed_at < now() - interval '5 minutes'))
    order by r.id limit 100 for update of r skip locked
  ), claimed as (
    update public.date_push_reminders r
       set status = 'sending', attempts = r.attempts + 1, claimed_at = now(), claim_id = gen_random_uuid()
      from eligible e where r.id = e.id
      returning r.id, r.claim_id, r.subscription_id
  )
  select c.id, c.claim_id, s.endpoint, s.p256dh, s.auth_key
    from claimed c join public.date_push_subscriptions s on s.id = c.subscription_id;
end;
$$;

create function public.finish_date_push_reminder(p_id uuid, p_claim_id uuid, p_sent boolean, p_expired boolean, p_error text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare sub_id uuid;
begin
  update public.date_push_reminders
     set status = case when p_sent then 'sent' else 'failed' end,
         sent_at = case when p_sent then now() else null end,
         last_error = case when p_sent then null else left(coalesce(p_error, 'Delivery failed'), 200) end
   where id = p_id and claim_id = p_claim_id and status = 'sending'
   returning subscription_id into sub_id;
  if not found then raise exception 'Reminder claim not found'; end if;
  if p_expired then delete from public.date_push_subscriptions where id = sub_id; end if;
end;
$$;

revoke all on function public.get_date_push_public_key(), public.save_date_push_subscription(text,text,text),
  public.remove_date_push_subscription(text), public.has_date_push_subscription(text), public.claim_date_push_reminders(),
  public.finish_date_push_reminder(uuid,uuid,boolean,boolean,text),
  public.date_push_reminder_due(public.date_bookings), public.authorize_date_push_job(text),
  public.ensure_date_push_vapid(text,text) from public, anon, authenticated;
grant execute on function public.get_date_push_public_key(), public.save_date_push_subscription(text,text,text),
  public.remove_date_push_subscription(text), public.has_date_push_subscription(text) to authenticated;
grant execute on function public.claim_date_push_reminders(), public.finish_date_push_reminder(uuid,uuid,boolean,boolean,text),
  public.authorize_date_push_job(text), public.ensure_date_push_vapid(text,text) to service_role;

commit;
