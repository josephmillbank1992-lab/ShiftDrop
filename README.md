# ShiftDrop

A coming-soon landing page for the Essex launch, with a single audience-aware form and separate worker and business waitlists. The form opens only when the storage configuration, privacy details and activation flag are present.

## Preview

Deploy the repository to Vercel as an Other project. The static pages are in `public/` and `api/waitlist.js` is a dependency-free Node serverless function. To inspect the layout locally, run `python -m http.server 8000 --directory public` and visit `http://localhost:8000`. Use Vercel Dev for the function.

## Enable the waitlist

1. Create or choose a dedicated ShiftDrop Supabase project and apply the migration in `supabase/migrations/`. Read each list separately in Supabase Table Editor.
2. Set `SUPABASE_URL` to the project URL and store `SUPABASE_SECRET_KEY` as a sensitive Vercel environment variable. Use a dedicated Supabase secret API key.
3. Set `SHIFTDROP_CONTROLLER` and `SHIFTDROP_PRIVACY_EMAIL` to the legal controller identity and confirmed privacy inbox. Set `SHIFTDROP_PROCESSING_NOTICE` to the confirmed provider and international transfer details, and `SHIFTDROP_RETENTION_NOTICE` to the agreed data retention schedule. These four values are public.
4. Add the confirmed social URLs using `SHIFTDROP_INSTAGRAM_URL`, `SHIFTDROP_TIKTOK_URL`, `SHIFTDROP_FACEBOOK_URL` or `SHIFTDROP_LINKEDIN_URL`. Only configured profiles appear in the footer.
5. Set `SHIFTDROP_WAITLIST_OPEN=true`, redeploy to a preview environment, submit a synthetic registration through each audience path, and verify both tables. Remove the test rows before using the database for public registrations.

The waitlist captures consent for launch emails. Use the configured privacy inbox to handle withdrawals and delete the corresponding rows. Launch emails can be sent when the Essex rollout is ready.

## Welcome emails and owner access

The `waitlist_emails_and_exports` migration adds unsubscribe preferences and an email outbox. Apply it to Kay’s existing ShiftDrop project before activating the email features. It queues jobs only for new inserts: existing registrations are not automatically emailed, and repeat submissions do not create duplicate jobs. An unsubscribe applies to the selected audience list. A previously unsubscribed address remains unsubscribed on a repeat submission; handle a request to rejoin through support after verifying the request.

Configure these **server-side** Vercel variables:

- `RESEND_API_KEY`: a sending key for ShiftDrop’s verified domain.
- `SHIFTDROP_EMAIL_FROM`: `ShiftDrop <connect@shiftdropuk.com>` after domain verification.
- `SHIFTDROP_NOTIFICATION_EMAIL`: Kay’s confirmed destination for sign-up alerts.
- `SHIFTDROP_UNSUBSCRIBE_SECRET`: a generated, stable random secret of at least 32 bytes. Keep it stable so existing email links keep working.
- `SHIFTDROP_ADMIN_EMAILS`: comma-separated confirmed emails allowed to sign in. Create a confirmed Supabase Auth user for Kay through the normal invitation/password setup flow. This is an application user, separate from her Supabase dashboard account.
- `SHIFTDROP_EMAILS_ENABLED=true`: activate only after sender verification, migration and test delivery.
- `CRON_SECRET`: a random secret if configuring scheduled retries at `/api/email-retry`.

The owner page is `/admin.html`. Supabase verifies the password and the server verifies the user on every protected request. The access token stays in a Secure, HttpOnly, SameSite cookie, with a maximum one-hour browser session. No public signup, browser database credentials or public read policies are added. Workers and businesses have separate paginated lists. Export defaults to opted-in registrations; the all-registrations export also includes consent/withdrawal timestamps. CSV formula cells are escaped. A launch campaign has **not** been sent or scheduled; use a fresh opted-in export when ready to launch.

New inserts and their email jobs are atomic. A failed email does not prevent saving the registration. Sending uses leased row locks plus a provider idempotency key. Pending jobs can be retried from the owner page or the protected retry endpoint. Configure a recurring Vercel Cron compatible with the current plan (recommended every 15 minutes); no schedule is enabled by this commit. Each retry handles up to four jobs. Jobs stop automatic retry after six attempts or twenty hours from the first attempt and appear as needing review. Check provider records before manually requeuing one, to avoid duplicates outside Resend’s 24-hour idempotency window. “Sent” means provider acceptance, not confirmed inbox delivery.

Before production activation, verify both audience paths, duplicate submissions, unsubscribe suppression, authorised and unauthorised admin access, CSV export and actual email delivery using a controlled test address. Confirm the privacy processing notice includes Resend and appropriate provider details. Do not reuse another client’s sending account or credentials.

Run the server behavior checks with `node --test test/*.test.js`.

