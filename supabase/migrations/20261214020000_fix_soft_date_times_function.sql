begin;

drop function if exists public.process_date_action_with_times(text, uuid, uuid, uuid, date[], uuid, date, time[]);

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
