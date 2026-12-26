begin;

alter table public.sandbox_identity_verifications
  add column if not exists test_bypass boolean not null default false;

commit;
