begin;

alter table public.date_venues
  add column if not exists branch_code text unique,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

create or replace function public.get_my_date_venues()
returns table (id uuid, name text, address text, city text)
language sql stable security definer set search_path = ''
as $$
  select v.id, v.name, v.address, v.city
    from public.date_venues v
   where auth.uid() is not null
     and v.active
     and v.branch_code is not null
     and v.latitude is not null
     and v.longitude is not null
   order by v.name;
$$;

create or replace function public.select_existing_date_branch(p_booking_id uuid, p_venue_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_booking public.date_bookings%rowtype;
begin
  select * into v_booking from public.date_bookings
   where id = p_booking_id and female_user_id = auth.uid()
   for update;
  if not found then
    raise exception 'Date booking not found';
  end if;
  if v_booking.status not in ('pending', 'confirmed')
     or (v_booking.status = 'confirmed' and v_booking.confirmed_date < (now() at time zone 'Africa/Lagos')::date) then
    raise exception 'A branch cannot be selected for this booking';
  end if;
  if exists (select 1 from public.date_venues where id = v_booking.venue_id and branch_code is not null) then
    raise exception 'This booking already has a branch';
  end if;
  if not exists (select 1 from public.date_venues where id = p_venue_id and active
                 and branch_code is not null and latitude is not null and longitude is not null) then
    raise exception 'Choose an available Coldstone branch';
  end if;
  update public.date_bookings set venue_id = p_venue_id, updated_at = now() where id = p_booking_id;
end;
$$;

revoke all on function public.get_my_date_venues() from public, anon;
grant execute on function public.get_my_date_venues() to authenticated;
revoke all on function public.select_existing_date_branch(uuid, uuid) from public, anon;
grant execute on function public.select_existing_date_branch(uuid, uuid) to authenticated;

commit;
