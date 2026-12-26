begin;
do $$
declare r record;
begin
  if has_table_privilege('anon', 'public.vip_waitlist', 'select')
    or has_function_privilege('anon', 'public.reserve_vip_waitlist(text,text,text)', 'execute') then
    raise exception 'Waitlist data or reservation function is exposed';
  end if;
  delete from public.vip_waitlist;
  delete from public.vip_waitlist_rate_limit;
  select * into r from public.reserve_vip_waitlist('one@example.test', 'Lagos', '25-39');
  if r.result <> 'reserved' then raise exception 'Valid entry rejected'; end if;
  update public.vip_waitlist set delivery_status = 'sent' where id = r.entry_id;
  select * into r from public.reserve_vip_waitlist('one@example.test', 'Lagos', '25-39');
  if r.result <> 'sent' or (select count(*) from public.vip_waitlist) <> 1 then
    raise exception 'Duplicate entry was not handled';
  end if;
  select * into r from public.reserve_vip_waitlist('invalid', 'Lagos', '25-39');
  if r.result <> 'invalid' then raise exception 'Invalid email accepted'; end if;
  select * into r from public.reserve_vip_waitlist('two@example.test', 'Not a state', '25-39');
  if r.result <> 'invalid' then raise exception 'Invalid state accepted'; end if;
  insert into public.vip_waitlist(email, state, age_band, delivery_status)
    select 'filler' || n || '@example.test', 'Lagos', '40+', 'sent' from generate_series(1, 198) n;
  if not public.vip_waitlist_is_open() then raise exception 'Closed before 200 entries'; end if;
  select * into r from public.reserve_vip_waitlist('last@example.test', 'Federal Capital Territory', '40+');
  if r.result <> 'reserved' or public.vip_waitlist_is_open() then raise exception '200th entry failed'; end if;
  select * into r from public.reserve_vip_waitlist('extra@example.test', 'Lagos', '40+');
  if r.result <> 'full' then raise exception 'Capacity not enforced'; end if;
end;
$$;
rollback;
