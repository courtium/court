-- Fix for canceling dates: reset recommendation status to allow re-inviting
-- This creates a trigger that automatically resets status when a date is cancelled

create or replace function public.reset_recommendation_on_date_cancel()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'cancelled' and old.status = 'confirmed' then
    update public.ideal_recommendations
       set status = 'new'
     where (user_id = new.female_user_id and candidate_user_id = new.male_user_id)
        or (user_id = new.male_user_id and candidate_user_id = new.female_user_id);
  end if;
  return new;
end;
$$;

drop trigger if exists reset_recommendation_on_date_cancel_trigger on public.date_bookings;

create trigger reset_recommendation_on_date_cancel_trigger
  after update on public.date_bookings
  for each row
  execute function public.reset_recommendation_on_date_cancel();
