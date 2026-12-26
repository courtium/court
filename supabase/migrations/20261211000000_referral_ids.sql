begin;

create table public.referral_ids (
  user_id uuid primary key references auth.users(id) on delete cascade,
  referral_number bigint generated always as identity unique
);
alter table public.referral_ids enable row level security;
revoke all on public.referral_ids from public, anon, authenticated;

create function public.create_referral_id_for_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.referral_ids (user_id) values (new.id);
  return new;
end;
$$;
revoke all on function public.create_referral_id_for_user() from public, anon, authenticated;
create trigger create_referral_id_after_signup
after insert on auth.users for each row execute function public.create_referral_id_for_user();

insert into public.referral_ids (user_id)
select id from auth.users order by created_at, id;

create table public.referral_invite_limits (
  user_id uuid primary key references auth.users(id) on delete cascade,
  window_started_at timestamptz not null default now(),
  attempts integer not null default 1
);
alter table public.referral_invite_limits enable row level security;
revoke all on public.referral_invite_limits from public, anon, authenticated;

create function public.reserve_referral_invite(p_user_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare v_attempts integer;
begin
  insert into public.referral_invite_limits (user_id) values (p_user_id)
  on conflict (user_id) do update
    set window_started_at = case when referral_invite_limits.window_started_at <= now() - interval '1 hour'
      then now() else referral_invite_limits.window_started_at end,
      attempts = case when referral_invite_limits.window_started_at <= now() - interval '1 hour'
        then 1 else referral_invite_limits.attempts + 1 end
  returning attempts into v_attempts;
  return v_attempts <= 5;
end;
$$;
revoke all on function public.reserve_referral_invite(uuid) from public, anon, authenticated;
grant execute on function public.reserve_referral_invite(uuid) to service_role;
grant select on public.referral_ids to service_role;

commit;
