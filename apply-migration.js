import { createClient } from "@supabase/supabase-js"

const supabaseUrl = "https://jbugfxryvemyysxvdqvt.supabase.co"
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseServiceKey) {
  console.error("SUPABASE_SERVICE_ROLE_KEY environment variable is required")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

const sql = `
-- Fix date booking validation to allow users with basic profile data
-- even if questionnaire_complete is not set

drop function if exists public.process_date_action(text, uuid, uuid, uuid, date[], uuid, date);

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
  -- Relaxed validation: check for basic profile data only
  select lower(gender), location_state
    into v_actor_gender, v_actor_state
    from public.onboarding_profiles
   where user_id = p_actor_user_id;

  if v_actor_gender is null or v_actor_state is null then
    raise exception 'A completed profile is required';
  end if;

  if p_action = 'create' then
    if v_actor_gender <> 'female' then
      raise exception 'Only the invited female user can book a date';
    end if;

    select lower(gender)
      into v_other_gender
      from public.onboarding_profiles
     where user_id = p_other_user_id;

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

revoke all on function public.process_date_action(text, uuid, uuid, uuid, date[], uuid, date)
  from public, anon, authenticated;
grant execute on function public.process_date_action(text, uuid, uuid, uuid, date[], uuid, date)
  to service_role;
`

async function main() {
  try {
    console.log("Executing migration SQL...")
    // Use the admin API to execute raw SQL
    const { data, error } = await supabase.rpc("pg_net_http_post", {
      url: `${supabaseUrl}/rest/v1/sql`,
      headers: JSON.stringify({
        Authorization: `Bearer ${supabaseServiceKey}`,
        "Content-Type": "application/json",
      }),
      body: JSON.stringify({ query: sql }),
      timeout_milliseconds: 30000,
    })

    if (error) {
      console.error("RPC error:", error)
      process.exit(1)
    }

    console.log("Migration executed successfully!")
    console.log("Response:", data)
  } catch (err) {
    console.error("Error:", err)
    process.exit(1)
  }
}

main()
