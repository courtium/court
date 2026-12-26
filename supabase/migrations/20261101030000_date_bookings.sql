-- Soft date management: venues, bookings and booking actions.

create table if not exists public.date_venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text,
  state text not null,
  city text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists date_venues_state_idx
  on public.date_venues (lower(state))
  where active;

alter table public.date_venues enable row level security;

drop policy if exists "Authenticated users read active date venues" on public.date_venues;
create policy "Authenticated users read active date venues"
  on public.date_venues for select
  to authenticated
  using (active);

-- Placeholder rows: replace with real Cold Stone locations.
insert into public.date_venues (name, address, state, city)
select v.name, v.address, v.state, v.city
  from (values
    ('Cold Stone Creamery - Ikeja (placeholder)', 'Update with real address', 'Lagos', 'Ikeja'),
    ('Cold Stone Creamery - Lekki (placeholder)', 'Update with real address', 'Lagos', 'Lekki'),
    ('Cold Stone Creamery - Victoria Island (placeholder)', 'Update with real address', 'Lagos', 'Victoria Island')
  ) as v(name, address, state, city)
 where not exists (select 1 from public.date_venues);

create table if not exists public.date_bookings (
  id uuid primary key default gen_random_uuid(),
  female_user_id uuid not null references auth.users(id) on delete cascade,
  male_user_id uuid not null references auth.users(id) on delete cascade,
  proposed_dates date[] not null,
  venue_id uuid not null references public.date_venues(id),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'cancelled')),
  confirmed_date date,
  cancelled_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint date_bookings_two_dates check (cardinality(proposed_dates) = 2),
  constraint date_bookings_distinct_users check (female_user_id <> male_user_id)
);

create unique index if not exists date_bookings_one_open_per_pair
  on public.date_bookings (female_user_id, male_user_id)
  where status in ('pending', 'confirmed');

alter table public.date_bookings enable row level security;

drop policy if exists "Participants read their date bookings" on public.date_bookings;
create policy "Participants read their date bookings"
  on public.date_bookings for select
  to authenticated
  using (auth.uid() in (female_user_id, male_user_id));

create or replace function public.get_my_date_bookings()
returns table (
  id uuid,
  status text,
  proposed_dates date[],
  confirmed_date date,
  venue_name text,
  venue_address text,
  venue_city text,
  my_role text,
  other_user_id uuid,
  other_first_name text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id,
         b.status,
         b.proposed_dates,
         b.confirmed_date,
         v.name,
         v.address,
         v.city,
         case when b.female_user_id = auth.uid() then 'female' else 'male' end,
         p.user_id,
         p.first_name,
         b.created_at
    from public.date_bookings as b
    join public.date_venues as v on v.id = b.venue_id
    left join public.onboarding_profiles as p
      on p.user_id = case when b.female_user_id = auth.uid()
                          then b.male_user_id else b.female_user_id end
   where auth.uid() in (b.female_user_id, b.male_user_id)
     and b.status <> 'cancelled'
   order by b.created_at desc;
$$;

create or replace function public.get_my_date_venues()
returns table (id uuid, name text, address text, city text)
language sql
stable
security definer
set search_path = ''
as $$
  select v.id, v.name, v.address, v.city
    from public.date_venues as v
    join public.onboarding_profiles as p on p.user_id = auth.uid()
   where v.active
     and lower(v.state) = lower(p.location_state)
   order by v.city, v.name;
$$;

create or replace function public.process_date_action(
  p_action text,
  p_actor_user_id uuid,
  p_other_user_id uuid default null,
  p_booking_id uuid default null,
  p_dates date[] default null,
  p_venue_id uuid default null,
  p_chosen_date date default null
)
returns table (
  event text,
  booking_id uuid,
  actor_first_name text,
  other_first_name text,
  actor_email text,
  other_email text,
  proposed_dates date[],
  confirmed_date date,
  venue_name text,
  venue_address text
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_booking public.date_bookings%rowtype;
  v_actor_gender text;
  v_other_gender text;
  v_venue public.date_venues%rowtype;
  v_actor_state text;
  v_other_id uuid;
  v_event text;
begin
  select lower(gender), location_state
    into v_actor_gender, v_actor_state
    from public.onboarding_profiles
   where user_id = p_actor_user_id
     and questionnaire_complete is true;

  if v_actor_gender is null then
    raise exception 'A completed profile is required';
  end if;

  if p_action = 'create' then
    if v_actor_gender <> 'female' then
      raise exception 'Only the invited female user can book a date';
    end if;

    select lower(gender)
      into v_other_gender
      from public.onboarding_profiles
     where user_id = p_other_user_id
       and questionnaire_complete is true;

    if v_other_gender is distinct from 'male' then
      raise exception 'The selected partner is unavailable';
    end if;

    if not exists (
      select 1 from public.ideal_recommendations
       where user_id = p_actor_user_id
         and candidate_user_id = p_other_user_id
         and status = 'accepted'
    ) then
      raise exception 'You can only book a date after accepting an invite';
    end if;

    if p_dates is null or cardinality(p_dates) <> 2
       or p_dates[1] = p_dates[2]
       or least(p_dates[1], p_dates[2]) <= current_date
       or greatest(p_dates[1], p_dates[2]) > current_date + 90 then
      raise exception 'Choose two different upcoming dates within the next 90 days';
    end if;

    select * into v_venue
      from public.date_venues
     where id = p_venue_id
       and active
       and lower(state) = lower(v_actor_state);

    if not found then
      raise exception 'Choose a venue in your state';
    end if;

    insert into public.date_bookings (female_user_id, male_user_id, proposed_dates, venue_id)
    values (p_actor_user_id, p_other_user_id,
            array[least(p_dates[1], p_dates[2]), greatest(p_dates[1], p_dates[2])],
            v_venue.id)
    returning * into v_booking;

    v_event := 'created';
    v_other_id := p_other_user_id;
  else
    select * into v_booking
      from public.date_bookings
     where id = p_booking_id
       and p_actor_user_id in (female_user_id, male_user_id)
     for update;

    if not found then
      raise exception 'Date booking not found';
    end if;

    if v_booking.status <> 'pending'
       and not (p_action = 'cancel' and v_booking.status = 'confirmed') then
      raise exception 'This date booking can no longer be changed';
    end if;

    v_other_id := case when p_actor_user_id = v_booking.female_user_id
                       then v_booking.male_user_id else v_booking.female_user_id end;

    if p_action = 'confirm' then
      if p_actor_user_id <> v_booking.male_user_id then
        raise exception 'Only the invited male user can confirm the date';
      end if;
      if p_chosen_date is null or not (p_chosen_date = any (v_booking.proposed_dates)) then
        raise exception 'Choose one of the proposed dates';
      end if;
      if p_chosen_date <= current_date then
        raise exception 'This date has passed';
      end if;

      update public.date_bookings
         set status = 'confirmed',
             confirmed_date = p_chosen_date,
             updated_at = now()
       where id = v_booking.id
       returning * into v_booking;

      v_event := 'booked';
    elsif p_action = 'cancel' then
      update public.date_bookings
         set status = 'cancelled',
             cancelled_by = p_actor_user_id,
             updated_at = now()
       where id = v_booking.id
       returning * into v_booking;

      -- Reset recommendation status when date is cancelled
      update public.ideal_recommendations
         set status = 'new'
       where (user_id = v_booking.female_user_id and candidate_user_id = v_booking.male_user_id)
          or (user_id = v_booking.male_user_id and candidate_user_id = v_booking.female_user_id);

      v_event := 'cancelled';
    else
      raise exception 'Unsupported date action';
    end if;
  end if;

  select * into v_venue from public.date_venues where id = v_booking.venue_id;

  return query
  select v_event,
         v_booking.id,
         actor.first_name,
         other.first_name,
         actor_user.email::text,
         other_user.email::text,
         v_booking.proposed_dates,
         v_booking.confirmed_date,
         v_venue.name,
         v_venue.address
    from public.onboarding_profiles as actor
    join public.onboarding_profiles as other on other.user_id = v_other_id
    join auth.users as actor_user on actor_user.id = p_actor_user_id
    join auth.users as other_user on other_user.id = v_other_id
   where actor.user_id = p_actor_user_id;
end;
$$;

revoke all on function public.get_my_date_bookings() from public, anon;
grant execute on function public.get_my_date_bookings() to authenticated;

revoke all on function public.get_my_date_venues() from public, anon;
grant execute on function public.get_my_date_venues() to authenticated;

revoke all on function public.process_date_action(text, uuid, uuid, uuid, date[], uuid, date)
  from public, anon, authenticated;
grant execute on function public.process_date_action(text, uuid, uuid, uuid, date[], uuid, date)
  to service_role;
