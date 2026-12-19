# Deployment runbook

## Current production

| Resource | Configuration |
| --- | --- |
| GitHub | [walsh2232/nupitals](https://github.com/walsh2232/nupitals), main, public |
| Render | nupitals web service; service ID srv-dcdfio142hec73buru90; [fallback URL](https://nupitals.onrender.com) |
| Supabase | project vbywkzjypoanbrgbwbnj; [dashboard](https://supabase.com/dashboard/project/vbywkzjypoanbrgbwbnj) |
| Domain | [nupitals.com](https://nupitals.com); IONOS DNS |
| Runtime | Node 24, Bun pinned in .bun-version / render.yaml; Nitro node-server |
| Deploy | render.yaml; build `bun install --frozen-lockfile && bun run build`; start `node .output/server/index.mjs`; health /; auto deploy after checks pass |
| Billing | REVOLUT_CHECKOUT_ENABLED=false |

Both domains were verified and TLS issued; www redirects to apex. Render free instance sleeps when idle; use suitable capacity/always-on hosting before public commercial use. No cron service currently required. GitHub Pages is not suitable for this server application.

## Development and release

1. Check main and working tree. Install pinned Bun/Node; `bun install --frozen-lockfile`.
2. Copy .env.example to ignored .env.local and set **development** credentials. Public build-time settings: VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Server runtime only: SUPABASE_SERVICE_ROLE_KEY. Never put a service secret in VITE_* or Git. Keep checkout false.
3. Run `bun run dev`; `bun run test`, `bun run build`, `bun run typecheck`, `bun audit`. Review audit output even if CI succeeds.
4. Push a coherent commit to main. [GitHub Actions](https://github.com/walsh2232/nupitals/actions) runs frozen install, non-blocking audit, Vitest, build, type check, and production server smoke (home, designs, pricing, auth, reset, favicon, disabled webhook, security headers).
5. Check Render deploy commit/status and HTTPS smoke. For database changes apply compatible migration explicitly and independently; verify journal and policies. Record verification in status. Roll back to known-good app deployment if needed; DB rollback requires separate compatibility/data-safe plan. Don't rewrite history.

## Production Auth

Owner confirmed [URL configuration](https://supabase.com/dashboard/project/vbywkzjypoanbrgbwbnj/auth/url-configuration): Site URL `https://nupitals.com`; allowlist `https://nupitals.com/auth` and `https://nupitals.com/reset-password`. Fresh confirmation and recovery email/mobile tests remain pending. Never add broad wildcard redirects. Google OAuth needs a web client and exact Supabase provider callback (shown in dashboard); keep credentials in provider settings. Branded Auth templates and SMTP remain pending. Guest messages currently copy links, not send emails.

## DNS and TLS

| Type | Name | Current target |
| --- | --- | --- |
| A | @ | 216.24.57.1 |
| CNAME | www | nupitals.onrender.com |

Preserve MX, SPF, DKIM, DMARC, autodiscover, domain-connect and nameservers. For future cutover record existing records and use current target shown by hosting provider; remove only conflicting web records after verification. Both certificates are managed by Render; no manual IONOS SSL install needed. Verify apex and www, restore prior web records if cutover fails.

## Fresh environment setup (not for existing production)

1. Create a new Supabase project. Generate SQL in a temporary or ignored location with `node scripts/bootstrap-db.mjs > bootstrap.sql` (PowerShell 5: pipe to Out-File -Encoding utf8). Execute generated transaction in the new project's SQL Editor. Bootstrap refuses databases with existing weddings or migration journal. Never re-run on production.
2. Create private wedding-photos bucket; migrations install scoped policies. Configure Auth Site URL and exact redirect allowlist for that environment.
3. After signup and email confirmation, establish the owner via SQL Editor using the verified user's UUID privately. Existing production owner is already configured; do not duplicate or revoke it.

```sql
begin;
insert into public.user_roles (user_id, role)
select id, 'admin'::public.app_role from auth.users
where id = '<verified-owner-user-uuid>'::uuid and email_confirmed_at is not null
on conflict (user_id, role) do nothing;
insert into nupitals_private.platform_owners (user_id)
select id from auth.users
where id = '<verified-owner-user-uuid>'::uuid and email_confirmed_at is not null
on conflict do nothing;
commit;
```

4. Create Render Blueprint from render.yaml; set environment-specific public URL/key and private server secret directly in Render. Verify deployment and separate ordinary account denied admin access. Exercise test wedding creation, private photo, publish, guest RSVP, protected site, recovery and supported OAuth. Do not use actual customer data.
5. Configure authenticated SMTP and verify external delivery before enabling email features; configure billing separately per [Revolut runbook](revolut-payments.md), keep off until accepted.

Production migrations through 0010 were applied and journaled during initial setup/remediation. Never edit applied migration SQL; append a new migration and verify schema/RLS, grants and journal in the intended environment. Keep backup/restore and incident procedures on roadmap until implemented.

## Administrator authenticator

Keep Supabase TOTP enrollment and verification enabled. After email sign-in, admins without a verified TOTP factor set one up on /admin-verify. Scan the QR code or enter the manual key in an authenticator app. Never send an enrollment key, QR code or one-time code to support. Verification is required for each new admin session. A lost device requires verified account recovery through the Supabase project owner. Do not downgrade access checks to restore a session.
