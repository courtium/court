begin;

create table public.consent_records (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  consent_type text not null check (consent_type in ('terms_privacy', 'nin_verification')),
  document_version text not null,
  notice_version text not null,
  accepted_at timestamptz not null default now(),
  source text not null check (source in ('onboarding', 'recommendation_verification')),
  metadata jsonb not null default '{}'::jsonb,
  unique (user_id, consent_type, document_version, notice_version)
);
create index consent_records_user_idx on public.consent_records(user_id, accepted_at desc);
alter table public.consent_records enable row level security;
revoke all on public.consent_records from public, anon, authenticated;
grant select on public.consent_records to authenticated;

create policy "Users can read their own consent records"
  on public.consent_records for select to authenticated
  using (user_id = (select auth.uid()));

create function public.record_consent(
  p_user_id uuid,
  p_consent_type text,
  p_document_version text,
  p_notice_version text,
  p_source text,
  p_metadata jsonb default '{}'::jsonb
)
returns bigint language plpgsql security definer set search_path = ''
as $$
declare v_id bigint;
begin
  if p_user_id is null
    or p_consent_type not in ('terms_privacy', 'nin_verification')
    or coalesce(p_document_version, '') = ''
    or coalesce(p_notice_version, '') = ''
    or p_source not in ('onboarding', 'recommendation_verification')
  then
    raise exception 'Invalid consent record';
  end if;
  insert into public.consent_records (
    user_id, consent_type, document_version, notice_version, source, metadata
  ) values (
    p_user_id, p_consent_type, p_document_version, p_notice_version, p_source,
    coalesce(p_metadata, '{}'::jsonb)
  )
  on conflict (user_id, consent_type, document_version, notice_version) do nothing
  returning id into v_id;
  if v_id is null then
    select id into v_id from public.consent_records
      where user_id = p_user_id
        and consent_type = p_consent_type
        and document_version = p_document_version
        and notice_version = p_notice_version;
  end if;
  return v_id;
end;
$$;
revoke all on function public.record_consent(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.record_consent(uuid, text, text, text, text, jsonb) to service_role;

create function public.capture_terms_privacy_consent()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_confirmed boolean := lower(coalesce(new.raw_user_meta_data ->> 'terms_privacy_confirmed', 'false')) = 'true';
  v_document_version text := new.raw_user_meta_data ->> 'terms_privacy_document_version';
  v_notice_version text := new.raw_user_meta_data ->> 'terms_privacy_notice_version';
begin
  if v_confirmed and coalesce(v_document_version, '') <> '' and coalesce(v_notice_version, '') <> '' then
    perform public.record_consent(
      new.id,
      'terms_privacy',
      v_document_version,
      v_notice_version,
      'onboarding',
      jsonb_build_object('age_confirmed', true)
    );
  end if;
  return new;
end;
$$;
revoke all on function public.capture_terms_privacy_consent() from public, anon, authenticated;
create trigger capture_terms_privacy_consent_after_signup
  after insert on auth.users for each row
  execute function public.capture_terms_privacy_consent();

commit;
