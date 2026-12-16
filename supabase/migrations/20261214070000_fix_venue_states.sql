-- Fix: Populate missing state values for Coldstone venues
-- These venues were created with empty state values, causing "Choose a venue in your state" errors

update public.date_venues set state = 'Lagos' where branch_code in ('apapa', 'festac', 'satellite', 'okota', 'itire', 'surulere', 'bode-thomas', 'lasu', 'agungi', 'sangotedo', 'badore', 'jakande', 'awoyaya', 'prime-mall', 'ikota', 'ikoyi', 'saka-tinubu', 'ajose', 'admiralty-i', 'admiralty-ii', 'yaba', 'freedom-way', 'egbeda', 'idimu', 'oko-oba', 'iju', 'ajao', 'ikotun', 'ikorodu', 'magodo', 'ogudu', 'gbagada', 'maryland', 'sawmill', 'jara-mall', 'agidingbi', 'aromire', 'simbiat', 'ikeja-city-mall', 'toyin', 'ogunnaike', 'ilupeju', 'chevron');
update public.date_venues set state = 'Ogun State' where branch_code in ('ota', 'abiola-way', 'ibara-abeokuta');
update public.date_venues set state = 'Oyo' where branch_code in ('ring-road', 'ibadan-mall', 'bodija', 'challenge', 'akobo');
update public.date_venues set state = 'Kwara' where branch_code = 'kwara-mall';
update public.date_venues set state = 'Ondo' where branch_code = 'akure';
update public.date_venues set state = 'Kaduna' where branch_code in ('ali-aklilu', 'barnawa');
update public.date_venues set state = 'Federal Capital Territory' where branch_code in ('nyanya', 'gateway-mall', 'jabi-mall', 'gwarimpa', 'wuse', 'kubwa', 'apo');
update public.date_venues set state = 'Plateau' where branch_code = 'jos';
update public.date_venues set state = 'Niger' where branch_code = 'minna';
update public.date_venues set state = 'Kano' where branch_code = 'bompai';
update public.date_venues set state = 'Imo' where branch_code = 'owerri';
update public.date_venues set state = 'Abia' where branch_code = 'aba';
update public.date_venues set state = 'Bayelsa' where branch_code = 'yenagoa';
update public.date_venues set state = 'Rivers' where branch_code in ('peter-odili', 'ph-olusegun-obasanjo', 'choba', 'shell');
update public.date_venues set state = 'Cross River' where branch_code = 'calabar';
update public.date_venues set state = 'Akwa Ibom' where branch_code = 'uyo';
update public.date_venues set state = 'Enugu' where branch_code = 'polo-park';
update public.date_venues set state = 'Anambra' where branch_code in ('awka', 'onitsha');
update public.date_venues set state = 'Delta' where branch_code in ('asaba', 'warri');
update public.date_venues set state = 'Edo' where branch_code in ('benin-ugbowo', 'benin-sapele');

commit;
