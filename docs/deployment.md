# Launching nupitals.com

The intended repository is [walsh2232/nupitals](https://github.com/walsh2232/nupitals). IONOS manages DNS. Render runs the Node server and Supabase provides authentication, PostgreSQL and private photo storage. The fresh installation starts with an empty guest list and no platform admin. The source archive contains no production secrets.

## 1. Prepare the backend

1. Create a new Supabase project you control. To generate the complete installation SQL from the repository root, run `node scripts/bootstrap-db.mjs > bootstrap.sql`. In Windows PowerShell 5 use `node scripts/bootstrap-db.mjs | Out-File bootstrap.sql -Encoding utf8`. Run the generated transaction in that new project's SQL Editor. It applies the migrations without pre-seeded admin accounts and records the baseline in the Drizzle journal. Keep generated SQL outside Git.
2. In Storage, create the private bucket `wedding-photos`. The migrations install policies for that exact name and wedding-prefixed paths.
3. In Auth Ã¢â€ â€™ URL Configuration, set Site URL to `https://nupitals.com`. Add `https://nupitals.com/auth` and `https://nupitals.com/reset-password` to the redirect list. During staging, add the corresponding HTTPS paths on the host-assigned domain and remove those entries after testing if staging is retired.
4. In Google Cloud, create a web OAuth client. Add the exact callback shown in Supabase's Google provider settings, normally `https://<project-ref>.supabase.co/auth/v1/callback`. Set the client ID and secret in that Supabase provider and enable it. For public email signup and recovery, configure Auth SMTP and verify delivery to an external account. Guest invitations use copyable links.
5. After signing up and confirming the owner account, copy its UUID from Supabase Auth Ã¢â€ â€™ Users. In the project's SQL Editor, grant that verified account access with the statement below, replacing the placeholder. Test `/admin` with both the owner and a separate ordinary account.

```sql
insert into public.user_roles (user_id, role)
select id, 'admin'::public.app_role
from auth.users
where id = '<verified-owner-user-uuid>'::uuid
on conflict (user_id, role) do nothing;

-- Protect the verified owner from delegated administrator revocation.
insert into nupitals_private.platform_owners (user_id)
select id from auth.users
where id = '<verified-owner-user-uuid>'::uuid and email_confirmed_at is not null
on conflict do nothing;
```

[Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) Ã‚Â· [Google OAuth setup](https://supabase.com/docs/guides/auth/social-login/auth-google) Ã‚Â· [Authentication email delivery](https://supabase.com/docs/guides/auth/auth-smtp)

## 2. Deploy from GitHub

Commit the project to the repository's `main` branch. GitHub Actions installs the locked packages, runs Vitest, builds both bundles, checks TypeScript and boots the production server. The smoke test requests the home page, favicon and disabled billing webhook using test-only settings. The application currently needs no scheduled job.

Create a Render Blueprint from that repository and its `render.yaml`. Grant access to the Nupitals repository. Enter the project's public URL and publishable key plus its server-only secret using the names in `.env.example`. The Blueprint selects a free preview instance and deploys subsequent commits after CI passes. Render's free service sleeps when idle. Choose an always-on instance before relying on immediate responses for guests or live billing. GitHub Pro and the hosting service are billed independently.

Check the assigned `onrender.com` URL first. Sign in, create a test wedding, upload a photo, publish it, and open its personal RSVP link in a signed-out browser. Submit a reply and verify the dashboard's total. Test a password-protected site, email recovery and Google sign-in. Keep checkout off until the sandbox purchase has been exercised.

[TanStack Node hosting](https://tanstack.com/start/latest/docs/framework/react/guide/hosting) Ã‚Â· [Render Blueprints](https://render.com/docs/blueprint-spec) Ã‚Â· [Free instance behavior](https://render.com/docs/free) Ã‚Â· [GitHub Pages usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)

## 3. Point IONOS to the verified service

Add the apex domain `nupitals.com` to the Render service. The Blueprint declares it. Render adds `www` as a redirect to the apex. Record the exact assigned service hostname and current IONOS records before editing. On December 9, 2026, the apex resolved to IPv4 `74.208.236.105` and IPv6 `2607:f1c0:100f:f000::200`. The resolver returned no `www` CNAME.

In IONOS Ã¢â€ â€™ Domains & SSL Ã¢â€ â€™ nupitals.com Ã¢â€ â€™ DNS, apply these web records after the staging checks pass.

| Name | Type | Target |
| --- | --- | --- |
| `@` (apex) | A | `216.24.57.1`, subject to the value shown by Render at cutover |
| `www` | CNAME | The service hostname Render actually assigned, without a scheme or path |

Replace conflicting web records for these two names and remove the previous apex AAAA record when switching the A record to Render. Keep mail, verification records and nameservers. In Render, verify both hostnames and wait for TLS issuance. Open `https://www.nupitals.com` and confirm it redirects to `https://nupitals.com`. Repeat sign-in, recovery and a private guest RSVP from the custom domain. If the new host fails during cutover, restore the recorded web records in IONOS.

[IONOS Domains & SSL](https://my.ionos.ca/domain/) Ã‚Â· [Render DNS targets](https://render.com/docs/configure-other-dns) Ã‚Â· [Render domain verification and HTTPS](https://render.com/docs/custom-domains)

## Code review findings

- The shared site renderer, pure wedding rules and per-request query cache are good boundaries for future work. Keep changes to RSVP validation and display in these shared paths.
- A privileged Supabase client serves signed-out guest routes and administrative operations. The dashboard uses row-level security. Moving either privileged workload to static JavaScript would expose access across weddings.
- A password-protected site with a missing stored hash previously passed its password check. The standalone version keeps that site locked.
- Guest name lookup previously returned multiple households and their RSVP tokens when full names coincided. Ambiguous matches now prompt for a personal link. The server checks across result pages before returning an invitation.
- RSVP write errors now reach the guest form, which keeps the reply available for retry. Responses, dietary details and custom answers still save in separate writes. A database transaction would prevent an interrupted submission from leaving a partial reply.
- The original package included CDN pointers for the three stock images. The original image URLs require an authenticated preview. The standalone defaults use independent Unsplash images. User wedding photos follow the private storage path described above.
