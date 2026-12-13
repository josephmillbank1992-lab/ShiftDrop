# ShiftDrop

The coming-soon website for ShiftDrop's Essex launch. Workers and businesses can register their interest using separate waiting lists.

Website: [shiftdropuk.com](https://www.shiftdropuk.com)

Contact: connect@shiftdropuk.com

## Project structure

| Path                   | Purpose                                    |
| ---------------------- | ------------------------------------------ |
| `public/`              | Pages, styles, browser scripts and images  |
| `api/waitlist.js`      | Signup validation and database writes      |
| `supabase/migrations/` | Database schema and access rules           |
| `vercel.json`          | Hosting configuration and response headers |

## Services

- **Hostinger:** domain and DNS management.
- **Vercel:** website hosting and the signup API.
- **Supabase:** separate worker and business waiting lists.
- **GitHub:** source code and version history.

The production code saves registrations to Supabase. Welcome emails, owner notifications and waiting-list exports are prepared separately in [pull request #1](https://github.com/josephmillbank1992-lab/ShiftDrop/pull/1); they are not active in this version.

## Local preview

No build step or application dependencies are required. Run this from the repository root:

```sh
python -m http.server 8000 --directory public
```

Open `http://localhost:8000` to preview the pages. This serves static files only; use Vercel Dev to run the signup API locally.

## Deployment

Connect the repository to Vercel, select **Other** as the framework and use `public` as the output directory. Apply the migration in `supabase/migrations/` to the ShiftDrop Supabase project.

Configure the following environment variables in Vercel:

| Variable                      | Purpose                                             |
| ----------------------------- | --------------------------------------------------- |
| `SUPABASE_URL`                | ShiftDrop's Supabase project URL                    |
| `SUPABASE_SECRET_KEY`         | Server-side database credential; store as sensitive |
| `SHIFTDROP_CONTROLLER`        | Legal identity responsible for the waiting lists    |
| `SHIFTDROP_PRIVACY_EMAIL`     | Contact shown in the privacy notice                 |
| `SHIFTDROP_PROCESSING_NOTICE` | Provider and international processing details       |
| `SHIFTDROP_RETENTION_NOTICE`  | Data retention policy                               |
| `SHIFTDROP_WAITLIST_OPEN`     | Set to `true` to accept registrations               |

Optional social links use `SHIFTDROP_INSTAGRAM_URL`, `SHIFTDROP_TIKTOK_URL`, `SHIFTDROP_FACEBOOK_URL` and `SHIFTDROP_LINKEDIN_URL`. Only configured links appear in the footer.

The signup form stays closed until the database and privacy settings are present. Database credentials remain on the server.

Before launching a deployment, submit a controlled test registration for each audience and check the corresponding Supabase table. Read the lists in Supabase's Table Editor. Handle consent withdrawals through the published contact inbox.
