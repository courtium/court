begin;

-- Matching staff can review reports through the authenticated API and retrieve
-- evidence from the private report-evidence bucket using its evidence_path.
create table public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id),
  reported_user_id uuid not null references auth.users(id),
  reason text not null check (reason in ('Inappropriate behaviour', 'Harassment', 'Safety concern', 'Fake identity', 'No-show', 'Other')),
  details text check (char_length(details) <= 5000),
  evidence_path text unique,
  created_at timestamptz not null default now(),
  check (reporter_id <> reported_user_id)
);

alter table public.user_reports enable row level security;
revoke all on public.user_reports from public, anon, authenticated;
grant select on public.user_reports to authenticated;
create policy "Matching staff read reports" on public.user_reports
  for select to authenticated using (public.is_matching_staff());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('report-evidence', 'report-evidence', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

create policy "Users upload their report evidence" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'report-evidence' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Matching staff read report evidence" on storage.objects
  for select to authenticated
  using (bucket_id = 'report-evidence' and public.is_matching_staff());

create function public.search_report_members(p_query text)
returns table (user_id uuid, first_name text, surname text, profile_photo_url text)
language sql stable security definer set search_path = ''
as $$
  select p.user_id, p.first_name, p.surname, p.profile_photo_url
  from public.onboarding_profiles p
  where auth.uid() is not null and p.user_id <> auth.uid()
    and exists (
      select 1 from public.date_bookings b
      where b.status = 'confirmed'
        and ((b.female_user_id = auth.uid() and b.male_user_id = p.user_id)
          or (b.male_user_id = auth.uid() and b.female_user_id = p.user_id))
    )
    and char_length(trim(p_query)) between 2 and 100
    and nullif(trim(p.first_name), '') is not null
    and position(lower(trim(p_query)) in lower(concat_ws(' ', p.first_name, p.surname))) > 0
  order by p.first_name, p.surname, p.user_id
  limit 20;
$$;

create function public.submit_user_report(p_reported_user_id uuid, p_reason text, p_details text, p_evidence_path text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null or p_reported_user_id is null or p_reported_user_id = auth.uid()
     or not exists (
       select 1 from public.date_bookings b
       where b.status = 'confirmed'
         and ((b.female_user_id = auth.uid() and b.male_user_id = p_reported_user_id)
           or (b.male_user_id = auth.uid() and b.female_user_id = p_reported_user_id))
     ) then
    raise exception 'Select a confirmed-date partner';
  end if;
  if p_reason is null or p_reason not in ('Inappropriate behaviour', 'Harassment', 'Safety concern', 'Fake identity', 'No-show', 'Other') then
    raise exception 'Select a reason';
  end if;
  if char_length(p_details) > 5000 then
    raise exception 'Description must be at most 5000 characters';
  end if;
  if p_evidence_path is not null and (
    (storage.foldername(p_evidence_path))[1] is distinct from auth.uid()::text
    or not exists (select 1 from storage.objects o where o.bucket_id = 'report-evidence' and o.name = p_evidence_path)
  ) then
    raise exception 'Evidence upload not found';
  end if;
  insert into public.user_reports (reporter_id, reported_user_id, reason, details, evidence_path)
  values (auth.uid(), p_reported_user_id, p_reason, nullif(trim(p_details), ''), p_evidence_path)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.can_delete_unsubmitted_report_evidence(p_path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null
    and (storage.foldername(p_path))[1] = auth.uid()::text
    and not exists (select 1 from public.user_reports r where r.evidence_path = p_path);
$$;
create policy "Users remove unsubmitted report evidence" on storage.objects
  for delete to authenticated
  using (bucket_id = 'report-evidence' and public.can_delete_unsubmitted_report_evidence(name));
create policy "Users read unsubmitted report evidence" on storage.objects
  for select to authenticated
  using (bucket_id = 'report-evidence' and public.can_delete_unsubmitted_report_evidence(name));

revoke all on function public.search_report_members(text), public.submit_user_report(uuid, text, text, text),
  public.can_delete_unsubmitted_report_evidence(text) from public, anon;
grant execute on function public.search_report_members(text), public.submit_user_report(uuid, text, text, text),
  public.can_delete_unsubmitted_report_evidence(text) to authenticated;

commit;
