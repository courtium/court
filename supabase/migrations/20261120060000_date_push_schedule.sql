begin;

create extension if not exists http with schema extensions;

do $$
begin
  if not exists (select 1 from vault.decrypted_secrets where name = 'courtium_date_push_job_secret') then
    perform vault.create_secret(replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''), 'courtium_date_push_job_secret');
  end if;
end;
$$;

create or replace function public.dispatch_date_push_reminders()
returns bigint language plpgsql security definer set search_path = ''
as $$
declare
  function_url text;
  anon_key text;
  job_secret text;
  response_status integer;
begin
  select decrypted_secret into function_url from vault.decrypted_secrets where name = 'courtium_date_push_url';
  select decrypted_secret into anon_key from vault.decrypted_secrets where name = 'courtium_date_push_anon_key';
  select decrypted_secret into job_secret from vault.decrypted_secrets where name = 'courtium_date_push_job_secret';
  if function_url is null or anon_key is null or job_secret is null then
    raise exception 'Date push reminder secrets are not configured in Vault';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '55');
  perform extensions.http_set_curlopt('CURLOPT_CONNECTTIMEOUT', '10');
  select response.status into response_status
    from extensions.http((
      'POST', function_url,
      array[row('Authorization', 'Bearer ' || anon_key)::extensions.http_header,
            row('x-courtium-job-secret', job_secret)::extensions.http_header],
      'application/json', '{}'
    )::extensions.http_request) response;
  if response_status <> 200 then
    raise exception 'Date push reminder request failed with status %', response_status;
  end if;
  return response_status;
end;
$$;
revoke all on function public.dispatch_date_push_reminders() from public, anon, authenticated;
select cron.schedule('courtium-date-push-reminders', '*/5 * * * *', 'select public.dispatch_date_push_reminders()');

commit;
