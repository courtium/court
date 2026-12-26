# VIP waitlist deployment

Apply `20261226000000_vip_waitlist.sql` and deploy `vip-waitlist` with JWT verification disabled: the homepage must be able to join before a user has an account. Configure `APP_URL` to the public HTTPS homepage URL, `RESEND_API_KEY`, and `CORS_ALLOWED_ORIGINS` if the frontend uses a different origin. `Feedback@courtium.app` must be a verified sender in Resend.

The function sends an onboarding link after reserving a unique email address. An entry counts towards the 200-person limit even if email delivery fails; retrying the same email after two minutes retries the invitation without taking another place. Resend acceptance does not guarantee delivery. No VIP fee waiver is applied or promised. The link opens the normal terms and privacy consent flow; it does not grant special access.

Only the service role can access the waitlist or reserve places. The endpoint limits overall submission attempts and duplicate delivery attempts, but these limits are not a substitute for bot protection. Before public launch, add an edge-level bot challenge and monitoring to prevent automated filling of the 200 places. Define a retention and deletion process for waitlist data.

Run `supabase test db` (or execute `supabase/tests/vip_waitlist.sql` against a migrated test database) to validate capacity and access controls.
