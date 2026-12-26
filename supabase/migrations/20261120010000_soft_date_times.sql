begin;

alter table public.date_bookings
  add column if not exists proposed_times time without time zone[];

alter table public.date_bookings
  add constraint date_bookings_two_times check (
    proposed_times is null or (
      cardinality(proposed_times) = 2
      and array_lower(proposed_times, 1) = 1
      and proposed_times[1] is not null
      and proposed_times[2] is not null
    )
  );

drop function public.get_my_date_bookings();

create function public.get_my_date_bookings()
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
  created_at timestamptz,
  proposed_times time without time zone[],
  confirmed_time time without time zone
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
         b.created_at,
         b.proposed_times,
         b.proposed_times[array_position(b.proposed_dates, b.confirmed_date)]
    from public.date_bookings as b
    join public.date_venues as v on v.id = b.venue_id
    left join public.onboarding_profiles as p
      on p.user_id = case when b.female_user_id = auth.uid()
                          then b.male_user_id else b.female_user_id end
   where auth.uid() in (b.female_user_id, b.male_user_id)
     and b.status <> 'cancelled'
   order by b.created_at desc;
$$;

revoke all on function public.get_my_date_bookings() from public, anon;
grant execute on function public.get_my_date_bookings() to authenticated;

create function public.process_date_action_with_times(
  p_action text,
  p_actor_user_id uuid,
  p_other_user_id uuid default null,
  p_booking_id uuid default null,
  p_dates date[] default null,
  p_venue_id uuid default null,
  p_chosen_date date default null,
  p_times time without time zone[] default null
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
  venue_address text,
  confirmed_time time without time zone
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  result record;
  selected_time time without time zone;
  reordered_times time without time zone[];
begin
  if p_action = 'create' then
    if p_times is null or cardinality(p_times) <> 2
      or array_lower(p_times, 1) <> 1
      or p_times[1] is null or p_times[2] is null
      or p_times[1] = '24:00'::time or p_times[2] = '24:00'::time
    then
      raise exception 'Choose a time for each proposed date';
    end if;
  end if;

  select * into result from public.process_date_action(
    p_action, p_actor_user_id, p_other_user_id, p_booking_id,
    p_dates, p_venue_id, p_chosen_date
  );

  if p_action = 'create' then
    -- Reorder times to match the order of dates
    reordered_times := case when p_dates[1] < p_dates[2]
                            then p_times else array[p_times[2], p_times[1]] end;
    update public.date_bookings b
       set proposed_times = reordered_times
     where b.id = result.booking_id;
  elsif p_action = 'confirm' then
    select b.proposed_times[array_position(b.proposed_dates, b.confirmed_date)]
      into selected_time
      from public.date_bookings b
     where b.id = result.booking_id;
  end if;

  return query select result.event, result.booking_id, result.actor_first_name,
    result.other_first_name, result.actor_email, result.other_email,
    result.proposed_dates, result.confirmed_date, result.venue_name,
    result.venue_address, selected_time;
end;
$$;

revoke all on function public.process_date_action_with_times(text, uuid, uuid, uuid, date[], uuid, date, time[])
  from public, anon, authenticated;
grant execute on function public.process_date_action_with_times(text, uuid, uuid, uuid, date[], uuid, date, time[])
  to service_role;

commit;
