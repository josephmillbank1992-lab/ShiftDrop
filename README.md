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

