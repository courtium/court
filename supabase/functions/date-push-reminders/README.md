# Soft-date location and reminders

Location sharing requires both participants to opt in on their confirmed date day and keep the Location screen visible. The server stores short-lived samples, checks both users against each other and their selected branch, and returns only a status. Expired samples are removed by the `courtium-location-cleanup` cron job.

Push reminders require HTTPS, notification permission, and a subscription on each device. On iOS, install the site to the Home Screen first. The reminder is due at 8:00 a.m. Nigeria time, or two hours before an earlier appointment, whichever is earlier. Nearby alerts are generated while the Location screen is open; the browser cannot track location after that screen closes.

Apply the date-location and date-push migrations and deploy this Edge Function. Before applying the schedule migration, create Vault secrets named `courtium_date_push_url` (the function URL) and `courtium_date_push_anon_key` (the project's legacy anon key). The migration creates the job secret; the function creates and stores the VAPID private key in Vault. Do not rotate the VAPID key without replacing existing browser subscriptions.

The scheduler calls the function synchronously through the `http` extension, avoiding a persistent request queue containing the job secret. Monitor `cron.job_run_details` for failed `courtium-date-push-reminders` and `courtium-location-cleanup` runs and the Edge Function logs for delivery failures. Expired push endpoints are removed; temporary failures are retried up to five times. Delivery is best effort, and a network failure after a successful send can result in a duplicate.
