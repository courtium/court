# Referral invitations

Apply `20261211000000_referral_ids.sql` and deploy `referral`. Existing accounts receive IDs in account creation order; new accounts receive one on creation. IDs are digits, padded to at least three places, and are not reused.

Set `REFERRAL_APP_URL` to the public HTTPS app URL (the same URL used for copied and emailed invitations), and configure `RESEND_API_KEY`, `EMAIL_FROM`, and any browser origins in `CORS_ALLOWED_ORIGINS`. `APP_URL` is also allowed as a browser origin, without changing where referral links point. Never put email credentials in the client. A localhost URL is usable for local UI testing but cannot be emailed. Update `REFERRAL_APP_URL` when a temporary tunnel URL changes.

The invite link opens the normal eligibility and signup journey. Apply `20261211010000_referral_rewards.sql` to record attribution for new signups and enable the sandbox rewards page. Apply `20261218000000_diaspora_payment_plan.sql` after the Paystack payment migration to include Diaspora payments in the sandbox reward calculations. Signups made before the referral migration cannot be attributed retroactively. A referral ID in the signup request is untrusted and is not sufficient evidence for a real reward.

Invited and NIN-test-verified counts are lifetime counts. The test reward is based on the first qualifying confirmed test payment and sandbox NIN verification for each referred account. The cycle is when both are complete in Nigeria time; dates on the 30th or 31st move to the next cycle. The highest qualifying tier applies, Premium and Exclusive counts are separate, and Diaspora payments count toward the Exclusive tier. Each additional three Exclusive-tier referrals beyond nine adds ₦20,000. The display is a simulation only: no payouts or real entitlement are created. A production rewards programme needs independently verified attribution, anti-abuse controls, reversal handling, legal terms and a separate payout process.

Invitations are limited to five attempts per user per hour, including failed provider sends; provider acceptance is not proof of delivery.
