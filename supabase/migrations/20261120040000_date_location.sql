begin;

create table public.date_location_sessions (
  booking_id uuid not null references public.date_bookings(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  lease_id uuid not null,
  expires_at timestamptz not null,
  latitude double precision,
  longitude double precision,
  accuracy double precision,
  sampled_at timestamptz,
  primary key (booking_id, user_id)
);

alter table public.date_location_sessions enable row level security;
revoke all on public.date_location_sessions from public, anon, authenticated;

create function public.clear_expired_date_locations()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.date_location_sessions where expires_at <= now();
  update public.date_location_sessions s
     set latitude = null, longitude = null, accuracy = null, sampled_at = null
   where sampled_at is not null
     and (sampled_at <= now() - interval '30 seconds'
       or (select count(*) from public.date_location_sessions x
           where x.booking_id = s.booking_id and x.expires_at > now()) < 2);
end;
$$;

create function public.date_location_start(p_booking_id uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  b public.date_bookings%rowtype;
  token uuid := gen_random_uuid();
begin
  select * into b from public.date_bookings
   where id = p_booking_id and auth.uid() in (female_user_id, male_user_id)
   for update;
  if not found or b.status <> 'confirmed'
     or b.confirmed_date is distinct from (now() at time zone 'Africa/Lagos')::date then
    raise exception 'Location is available only to participants on their confirmed date day';
  end if;
  if not exists (select 1 from public.date_venues v where v.id = b.venue_id
                 and v.branch_code is not null and v.latitude is not null and v.longitude is not null) then
    raise exception 'Choose a Coldstone branch before using location';
  end if;
  update public.date_location_sessions set latitude = null, longitude = null, accuracy = null, sampled_at = null
   where booking_id = b.id;
  insert into public.date_location_sessions (booking_id, user_id, lease_id, expires_at)
  values (b.id, auth.uid(), token, now() + interval '40 seconds')
  on conflict (booking_id, user_id) do update
    set lease_id = excluded.lease_id, expires_at = excluded.expires_at;
  return token;
end;
$$;

create function public.date_location_stop(p_booking_id uuid, p_lease_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from public.date_bookings
   where id = p_booking_id and auth.uid() in (female_user_id, male_user_id) for update;
  if not found then raise exception 'Date booking not found'; end if;
  delete from public.date_location_sessions
   where booking_id = p_booking_id and user_id = auth.uid() and lease_id = p_lease_id;
  if found then
    update public.date_location_sessions set latitude = null, longitude = null, accuracy = null, sampled_at = null
     where booking_id = p_booking_id;
  end if;
end;
$$;

create function public.date_location_update(
  p_booking_id uuid, p_lease_id uuid,
  p_latitude double precision default null, p_longitude double precision default null,
  p_accuracy double precision default null
)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  b public.date_bookings%rowtype;
  mine public.date_location_sessions%rowtype;
  partner public.date_location_sessions%rowtype;
  v public.date_venues%rowtype;
  partner_id uuid;
  pair_distance double precision;
  my_venue_distance double precision;
  partner_venue_distance double precision;
begin
  select * into b from public.date_bookings
   where id = p_booking_id and auth.uid() in (female_user_id, male_user_id) for update;
  if not found or b.status <> 'confirmed'
     or b.confirmed_date is distinct from (now() at time zone 'Africa/Lagos')::date then
    raise exception 'Location is available only to participants on their confirmed date day';
  end if;
  select * into v from public.date_venues where id = b.venue_id and branch_code is not null
    and latitude is not null and longitude is not null;
  if not found then raise exception 'Choose a Coldstone branch before using location'; end if;
  update public.date_location_sessions set expires_at = now() + interval '40 seconds'
   where booking_id = b.id and user_id = auth.uid() and lease_id = p_lease_id and expires_at > now()
   returning * into mine;
  if not found then raise exception 'Location session expired; turn it on again'; end if;
  partner_id := case when b.female_user_id = auth.uid() then b.male_user_id else b.female_user_id end;
  select * into partner from public.date_location_sessions
   where booking_id = b.id and user_id = partner_id and expires_at > now();
  if not found then
    update public.date_location_sessions set latitude = null, longitude = null, accuracy = null, sampled_at = null
     where booking_id = b.id;
    return 'waiting_for_partner';
  end if;
  if p_latitude is not null or p_longitude is not null or p_accuracy is not null then
    if p_latitude is null or p_longitude is null or p_accuracy is null
       or not (p_latitude between -90 and 90 and p_longitude between -180 and 180
               and p_accuracy between 0 and 50) then
      update public.date_location_sessions set latitude = null, longitude = null, accuracy = null, sampled_at = null
       where booking_id = b.id and user_id = auth.uid();
      return 'inaccurate';
    end if;
    update public.date_location_sessions
       set latitude = p_latitude, longitude = p_longitude, accuracy = p_accuracy, sampled_at = now()
     where booking_id = b.id and user_id = auth.uid() returning * into mine;
  end if;
  if mine.sampled_at is null or partner.sampled_at is null
     or mine.sampled_at <= now() - interval '30 seconds'
     or partner.sampled_at <= now() - interval '30 seconds' then
    return 'locating';
  end if;
  pair_distance := 12742000 * asin(sqrt(least(1.0,
    power(sin(radians(partner.latitude - mine.latitude) / 2), 2)
    + cos(radians(mine.latitude)) * cos(radians(partner.latitude))
    * power(sin(radians(partner.longitude - mine.longitude) / 2), 2))));
  my_venue_distance := 12742000 * asin(sqrt(least(1.0,
    power(sin(radians(v.latitude - mine.latitude) / 2), 2)
    + cos(radians(mine.latitude)) * cos(radians(v.latitude))
    * power(sin(radians(v.longitude - mine.longitude) / 2), 2))));
  partner_venue_distance := 12742000 * asin(sqrt(least(1.0,
    power(sin(radians(v.latitude - partner.latitude) / 2), 2)
    + cos(radians(partner.latitude)) * cos(radians(v.latitude))
    * power(sin(radians(v.longitude - partner.longitude) / 2), 2))));
  if pair_distance + mine.accuracy + partner.accuracy <= 100
     and my_venue_distance + mine.accuracy <= 100
     and partner_venue_distance + partner.accuracy <= 100 then
    return 'nearby';
  end if;
  return 'searching';
end;
$$;

create function public.clear_cancelled_date_locations()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status <> 'confirmed' or new.confirmed_date is distinct from old.confirmed_date
     or new.venue_id is distinct from old.venue_id then
    delete from public.date_location_sessions where booking_id = new.id;
  end if;
  return new;
end;
$$;
create trigger clear_cancelled_date_locations after update of status, confirmed_date, venue_id
  on public.date_bookings for each row execute function public.clear_cancelled_date_locations();

revoke all on function public.clear_expired_date_locations() from public, anon, authenticated;
revoke all on function public.date_location_start(uuid) from public, anon;
revoke all on function public.date_location_stop(uuid, uuid) from public, anon;
revoke all on function public.date_location_update(uuid, uuid, double precision, double precision, double precision) from public, anon;
grant execute on function public.date_location_start(uuid), public.date_location_stop(uuid, uuid),
  public.date_location_update(uuid, uuid, double precision, double precision, double precision) to authenticated;

select cron.schedule('courtium-location-cleanup', '* * * * *', 'select public.clear_expired_date_locations()');
commit;
