begin;

-- Branch names, addresses and map coordinates from https://coldstonecreamery.ng/locations.
insert into public.date_venues (branch_code, name, address, state, latitude, longitude, active)
values
  ('apapa', 'Coldstone - Apapa', '68 Calcutta Cres, Apapa, Lagos 102272, Lagos, Nigeria', 'Lagos', 6.4385286, 3.3642731, true),
  ('festac', 'Coldstone - Festac', '1st Ave, Festac Town, Lagos 102102, Lagos, Nigeria', 'Lagos', 6.4702789, 3.296032, true),
  ('satellite', 'Coldstone - Satellite', '434 Old Ojo Rd, opposite The Place Restaurant, Satellite Town, Lagos 102262, Lagos, Nigeria', 'Lagos', 6.455131, 3.2569526, true),
  ('okota', 'Coldstone - Okota', '92/94 Ago Palace Way, Ilasamaja, Lagos 102214, Lagos, Nigeria', 'Lagos', 6.5066805, 3.3091694, true),
  ('itire', 'Coldstone - Itire', '44 Itire St, Idi-Araba, Lagos 101283, Lagos, Nigeria', 'Lagos', 6.5130126, 3.3553319, true),
  ('surulere', 'Coldstone - Surulere', '84 Adeniran Ogunsanya St, Surulere, Lagos 101283, Lagos, Nigeria', 'Lagos', 6.4921649, 3.3565667, true),
  ('bode-thomas', 'Coldstone - Bode Thomas', '86 Bode Thomas St, off Adeniran Ogunsanya, junction, Lagos 101241, Lagos, Nigeria', 'Lagos', 6.489634400000001, 3.35621, true),
  ('lasu', 'Coldstone - Lasu', 'Lasu Rd, Road, Lagos 102101, Lagos, Nigeria', 'Lagos', 6.49262, 3.1993518, true),
  ('agungi', 'Coldstone - Agungi', '13 Agungi Ajiran Rd, Eti-Osa, Lekki 106104, Lagos, Nigeria', 'Lagos', 6.4402247, 3.5161306, true),
  ('sangotedo', 'Coldstone - Sangotedo', 'KM 34 Lekki - Epe Expy, Emperor Estate, Sangotedo 101245, Lagos, Nigeria', 'Lagos', 6.4680325, 3.640617599999999, true),
  ('badore', 'Coldstone - Badore', '54 Badore Rd, Lambasa, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.505604, 3.6035878, true),
  ('jakande', 'Coldstone - Jakande', 'Aro Ologolo Rd, Lekki Penninsula II, Lekki 106104, Lagos, Nigeria', 'Lagos', 6.4348741, 3.5148755, true),
  ('awoyaya', 'Coldstone - Awoyaya', 'FPFR+6RJ, Golf Rd, Lekki 105101, Lagos, Nigeria', 'Lagos', 6.4738627, 3.7414204, true),
  ('prime-mall', 'Coldstone - Prime Mall', 'Orchid Rd, Lekki Penninsula II, Lekki 106104, Lagos, Nigeria', 'Lagos', 6.4593676, 3.5119666, true),
  ('ikota', 'Coldstone - Ikota', 'Ikota Villa Estate, Rd 1, Country Road, &, Lekki 106104, Lagos, Nigeria', 'Lagos', 6.444661399999999, 3.5521326, true),
  ('ikoyi', 'Coldstone - Ikoyi', '193 Awolowo Rd, Ikoyi, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.4422229, 3.4184998, true),
  ('saka-tinubu', 'Coldstone - Saka Tinubu', '4 Saka Tinubu St, Victoria Island, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.4266794, 3.4169435, true),
  ('ajose', 'Coldstone - Ajose', '1 Ajose Adeogun St, Victoria Island, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.4303463, 3.4408387, true),
  ('admiralty-i', 'Coldstone - Admiralty I', '69B Admiralty Wy, Eti-Osa, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.4476282, 3.4749883, true),
  ('admiralty-ii', 'Coldstone - Admiralty Ii', 'Admiralty Wy, Eti-Osa, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.4361666, 3.4553062, true),
  ('yaba', 'Coldstone - Yaba', '344 Herbert Macaulay Wy, Yaba, Lagos 100001, Lagos, Nigeria', 'Lagos', 6.5113743, 3.3776031, true),
  ('freedom-way', 'Coldstone - Freedom Way', '39A Freedom Wy, Lekki Phase 1, Lagos 106104, Lagos, Nigeria', 'Lagos', 6.4377864, 3.4814712, true),
  ('ota', 'Coldstone - Ota', 'Idi Iroko Rd, Ota 112104, Ogun State, Nigeria', 'Ogun State', 6.6865159, 3.2213049, true),
  ('egbeda', 'Coldstone - Egbeda', '179 Akowonjo Rd, Egbeda, Lagos 102213, Lagos, Nigeria', 'Lagos', 6.6021427, 3.3074037, true),
  ('idimu', 'Coldstone - Idimu', '229, 231 Ikotun - Idimu Rd, Idimu, Lagos 102213, Lagos, Nigeria', 'Lagos', 6.5707403, 3.2836324, true),
  ('oko-oba', 'Coldstone - Oko Oba', '492 Old Abeokuta Rd, Orile Agege, Lagos 101232, Lagos, Nigeria', 'Lagos', 6.6482966, 3.3114318, true),
  ('iju', 'Coldstone - Iju', '123 Iju Rd, Ifako-Ijaiye, Lagos 101232, Lagos, Nigeria', 'Lagos', 6.6658522, 3.3236789, true),
  ('ajao', 'Coldstone - Ajao', '9A Osolo Wy, Ajao Estate, Lagos 100263, Lagos, Nigeria', 'Lagos', 6.541588399999999, 3.3337142, true),
  ('ikotun', 'Coldstone - Ikotun', 'H739+WQH, 75 Ikotun - Idimu Rd, Ikotun, Lagos 102213, Lagos, Nigeria', 'Lagos', 6.5548116, 3.2694953, true),
  ('ring-road', 'Coldstone - Ring Road', 'Multi Links Outlet, 6 MKO Abiola Way, Oluyole, Ibadan 200261, Oyo, Nigeria', 'Oyo', 7.368136999999999, 3.8601619, true),
  ('ibadan-mall', 'Coldstone - Ibadan Mall', '9V77+CFQ Bus Stop, Oomor House, Oni & Sons Wy, MKO Abiola Way, opposite High Court of Justice, New Gra, Ibadan 200273, Oyo, Nigeria', 'Oyo', 7.39444, 3.8659, true),
  ('bodija', 'Coldstone - Bodija', '36 Awolowo Ave, Bodija, Ibadan 200285, Oyo, Nigeria', 'Oyo', 7.417058, 3.903861, true),
  ('challenge', 'Coldstone - Challenge', 'orita challenge Orita Challenge Road, opp. First Bank PLC, along, Ìbàdàn 110115, Ìpínlẹ̀ Ọ̀yọ́, Nigeria', 'Oyo', 7.3390312, 3.8702231, true),
  ('akobo', 'Coldstone - Akobo', 'Akobo Road, Akobo, Ibadan, Oyo, Nigeria', 'Oyo', 7.436433, 3.9465013, true),
  ('kwara-mall', 'Coldstone - Kwara Mall', 'Fate Rd, Oko Erin 240102, Kwara, Nigeria', 'Kwara', 8.4979691, 4.5850037, true),
  ('akure', 'Coldstone - Akure', 'Parliament Rd, Akure, Ondo, Nigeria', 'Ondo', 7.2355502, 5.2187062, true),
  ('ikorodu', 'Coldstone - Ikorodu', '78 Oba Sekumade Rd, Ebute, Ikorodu 104101, Lagos, Nigeria', 'Lagos', 6.60431, 3.49322, true),
  ('magodo', 'Coldstone - Magodo', '66 Adekunle Banjo Ave, Magodo Brooks Estate, Lagos 105102, Lagos, Nigeria', 'Lagos', 6.6098665, 3.3718724, true),
  ('ogudu', 'Coldstone - Ogudu', '2 Kolawole Ashimi St, Ogudu, Lagos 105102, Lagos, Nigeria', 'Lagos', 6.5752415, 3.3923595, true),
  ('gbagada', 'Coldstone - Gbagada', '1A Idowu Olaitan St, Gbagada, Lagos 100234, Lagos, Nigeria', 'Lagos', 6.5483577, 3.3882985, true),
  ('maryland', 'Coldstone - Maryland', '340, 344 Ikorodu Rd, Anthony, Lagos 105102, Lagos, Nigeria', 'Lagos', 6.5655682, 3.3671106, true),
  ('sawmill', 'Coldstone - Sawmill', 'The Estate Secretariat, Ayonnusi Estate, Bolaji Balogun St, off Ikorodu - Shagamu Road, beside Domino's Pizza, Ikorodu, 104101, Lagos, Nigeria', 'Lagos', 6.72924, 3.52641, true),
  ('ali-aklilu', 'Coldstone - Ali Aklilu', 'Ali Akilu Road, Kaduna North 800283, Kaduna, Nigeria', 'Kaduna', 10.544313, 7.4379382, true),
  ('barnawa', 'Coldstone - Barnawa', '1B Zaire Rd, beside Chicken Republic, Barnawa, Barden Yana 800282, Kaduna, Nigeria', 'Kaduna', 10.4676448, 7.431607699999999, true),
  ('nyanya', 'Coldstone - Nyanya', 'Abuja - Keffi Expy, Karu, New Karu, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 9.0271454, 7.5780666, true),
  ('gateway-mall', 'Coldstone - Gateway Mall', 'Musa Yar'Adua expressway, Airport Rd, Abuja 900107, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 8.9910777, 7.394145200000001, true),
  ('jabi-mall', 'Coldstone - Jabi Mall', 'Bala Sokoto Wy, Jabi, Abuja 900108, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 9.076439100000002, 7.4253855, true),
  ('gwarimpa', 'Coldstone - Gwarimpa', '3rd Ave, Abuja 900108, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 9.0616333, 7.3987049, true),
  ('wuse', 'Coldstone - Wuse', '52 Aminu Kano Cres, Wuse 2, Abuja 904101, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 9.0796916, 7.4771421, true),
  ('jos', 'Coldstone - Jos', 'Jos 930103, Plateau, Nigeria', 'Plateau', 9.8995763, 8.891574799999999, true),
  ('kubwa', 'Coldstone - Kubwa', '83 Gado Nasko Rd, Abuja 901101, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 9.1534119, 7.3332751, true),
  ('minna', 'Coldstone - Minna', 'MG96+JWW, Bosso, Minna 920102, Niger, Nigeria', 'Niger', 9.6691206, 6.512339, true),
  ('bompai', 'Coldstone - Bompai', '2 Bompai Rd, Fagge, Kano 700213, Kano, Nigeria', 'Kano', 12.0052638, 8.5463273, true),
  ('apo', 'Coldstone - Apo', 'Murtala Mohammed Express Way, AMAC 900103, Federal Capital Territory, Nigeria', 'Federal Capital Territory', 9.00355, 7.48068, true),
  ('owerri', 'Coldstone - Owerri', 'Achike Udenwa Ave, New Owerri, Owerri 460281, Imo, Nigeria', 'Imo', 5.4699684, 7.014177, true),
  ('aba', 'Coldstone - Aba', '3 Factory Rd, Aba, 450101, Abia, Nigeria', 'Abia', 5.1190204, 7.369528, true),
  ('yenagoa', 'Coldstone - Yenagoa', 'Mbiama-Yenagoa Road, Yenagoa 569101, Bayelsa, Nigeria', 'Bayelsa', 4.936183, 6.3112971, true),
  ('peter-odili', 'Coldstone - Peter Odili', '300a Peter Odili Rd, opposite Everyday Supermarket, Trans Amadi, Port Harcourt 500101, Rivers, Nigeria', 'Rivers', 4.796612, 7.0417714, true),
  ('awka', 'Coldstone - Awka', 'Along, Onitsha - Enugu Expy, Awka 420110, Anambra, Nigeria', 'Anambra', 6.2235304, 7.0690735, true),
  ('ph-olusegun-obasanjo', 'Coldstone - Ph Olusegun Obasanjo', '44 Olu Obasanjo Rd, Umueme, Port Harcourt 500101, Rivers, Nigeria', 'Rivers', 4.815990999999999, 7.0065133, true),
  ('choba', 'Coldstone - Choba', 'Along East - West Road opposite Uniport First Gate, Port Harcourt 500102, Rivers, Nigeria', 'Rivers', 4.8933874, 6.9142085, true),
  ('shell', 'Coldstone - Shell', 'Plot 216 Port Harcourt - Aba Expy, Rumuokwurusi, Port Harcourt 500102, Rivers, Nigeria', 'Rivers', 4.8495341, 7.0526192, true),
  ('calabar', 'Coldstone - Calabar', '73 Ndidem Usang Iso Rd, Marian road, Leopad Town, Calabar 240212, Cross River, Nigeria', 'Cross River', 4.9767832, 8.3412563, true),
  ('uyo', 'Coldstone - Uyo', '94 Ikot Ekpene - Uyo Rd, Uyo 520101, Akwa Ibom, Nigeria', 'Akwa Ibom', 5.038524199999999, 7.9176467, true),
  ('polo-park', 'Coldstone - Polo Park', 'Polo Park Rd, GRA, Enugu 400102, Enugu, Nigeria', 'Enugu', 6.4587756, 7.4965335, true),
  ('onitsha', 'Coldstone - Onitsha', '40 Awka Rd, GRA, Onitsha 430231, Anambra, Nigeria', 'Anambra', 6.154310100000001, 6.794448099999999, true),
  ('jara-mall', 'Coldstone - Jara Mall', '1 Simbiat Abiola Way, Ikeja, 101233, Lagos, Nigeria', 'Lagos', 6.595487599999999, 3.3384796, true),
  ('asaba', 'Coldstone - Asaba', 'Central Area, Asaba 320242, Delta, Nigeria', 'Delta', 6.2161317, 6.6980065, true),
  ('warri', 'Coldstone - Warri', '65 Effurun-Sapele Rd, Enerhe, Warri 330102, Delta, Nigeria', 'Delta', 5.5285758, 5.7738637, true),
  ('benin-ugbowo', 'Coldstone - Benin Ugbowo', '191 Ugbowo-Lagos Rd, beside First Bank, Use, Benin City 300103, Edo, Nigeria', 'Edo', 6.379767999999999, 5.611136999999999, true),
  ('benin-sapele', 'Coldstone - Benin Sapele', 'KLM 4 Benin Sapele Rd, Benin City 300105, Edo, Nigeria', 'Edo', 6.29356, 5.63137, true),
  ('abiola-way', 'Coldstone - Abiola Way', 'Along, 37 M.K.O. Abiola Way, Sholola street, Ijeun Titun, Abeokuta 111102, Ogun State, Nigeria', 'Ogun State', 7.142164999999999, 3.3639898, true),
  ('ibara-abeokuta', 'Coldstone - Ibara Abeokuta', 'Roundabout Post Office Rd, Oke - Ilewo Road, Ibara, Abeokuta 111102, Ogun State, Nigeria', 'Ogun State', 7.1367261, 3.3324391, true),
  ('agidingbi', 'Coldstone - Agidingbi', '1 Wemco Rd, Agidingbi, Ikeja 101233, Lagos, Nigeria', 'Lagos', 6.631550799999999, 3.3537131, true),
  ('aromire', 'Coldstone - Aromire', '11 Aromire Ave, Ikeja, Lagos 101233, Lagos, Nigeria', 'Lagos', 6.6082145, 3.3477633, true),
  ('simbiat', 'Coldstone - Simbiat', '1 Simbiat Abiola Way, Ikeja, 101233, Lagos, Nigeria', 'Lagos', 6.595487599999999, 3.3384796, true),
  ('ikeja-city-mall', 'Coldstone - Ikeja City Mall', 'Obafemi Awolowo Wy, Alausa, Ojodu 101233, Lagos, Nigeria', 'Lagos', 6.6143564, 3.3581327, true),
  ('toyin', 'Coldstone - Toyin', '31, 33 Toyin St, Omole Phase 1, Lagos 101233, Lagos, Nigeria', 'Lagos', 6.596137199999999, 3.3520967, true),
  ('ogunnaike', 'Coldstone - Ogunnaike', '14C Joel Ogunnaike St, Ikeja GRA, Ikeja 101233, Lagos, Nigeria', 'Lagos', 6.586769299999999, 3.3551066, true),
  ('ilupeju', 'Coldstone - Ilupeju', '21 Coker Rd, Ilupeju, Lagos 100246, Lagos, Nigeria', 'Lagos', 6.5479199, 3.3613581, true),
  ('chevron', 'Coldstone - Chevron', 'Eti-Osa, Lekki 106104, Lagos, Nigeria', 'Lagos', 6.4412644, 3.5307741, true)
on conflict (branch_code) do update set name = excluded.name, address = excluded.address, state = excluded.state, latitude = excluded.latitude, longitude = excluded.longitude, active = excluded.active;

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
  v_other_id uuid;
  v_event text;
begin
  select lower(gender)
    into v_actor_gender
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
       and branch_code is not null
       and latitude is not null and longitude is not null
       and active;

    if not found then
      raise exception 'Choose an available venue';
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

commit;
