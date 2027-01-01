# Nupitals launch audit — 2026-12-10

## Scope

Source review of the application route inventory, auth and guest-facing server functions, database migrations and deployed policies, storage, billing, CSV exports, hosting configuration and CI. Public website and sign-in page were opened on the production HTTPS domain. This is a launch security review, not an independent penetration test or a claim that every authenticated interaction has passed.

## Findings and remediation

| Priority | Finding | Status |
| --- | --- | --- |
| High | Partner invitation tokens could be redeemed by a different email account or concurrently more than once. | Database function now consumes the invite atomically, matches a confirmed recipient email, and retains the signed-in-only grant. Wrong-recipient and token-reuse tests executed in a rolled-back database fixture. |
| High | Name-only RSVP access | Removed. The server requires a wedding-scoped personal token. Public schedules exclude restricted events. Verify with two households before launch. |
| High | Password and invitation abuse | Migration 0008 adds per-client and per-site limits before password verification, lookup and submission. Verify client attribution behind the production proxy. |
| High | Partial writes | RSVP now uses one service-only transaction. Rollback and repeat submission tested. Migration 0012 wraps website, household, event and message changes in membership-scoped transactions. |
| High | Authentication emails may link to localhost until the Supabase Site URL and redirect allowlist are configured. | Owner confirmed production Site URL and redirect allowlist configured; fresh confirmation/recovery links and mobile email delivery must be tested before public onboarding. |
| Medium | A delegated admin could revoke the platform owner's role. Unconfirmed accounts could be granted admin. | Production owner protected using a private database table and trigger. The protected owner identifier is assigned outside the public repository. Verified accounts required for new admin grants. |
| Medium | Guest site passwords used a fast SHA-256 hash. | New passwords use randomly salted PBKDF2-SHA256 at 600,000 iterations. Existing hashes are supported until reset. Durable online attempt limits remain required. |
| Medium | A protected wedding's unlocked content could remain in component state when navigating to another slug; account changes could leave cached authenticated queries. | Bind the unlocked state to its wedding slug and clear the query cache when identity changes. |
| Medium | Spreadsheet cells controlled by guests could be interpreted as formulas during export. | Prefix formula-like strings in CSV output, with regression test. |
| Medium | Personal invitation URLs could leak through referrers, and sensitive dynamic responses lacked explicit caching and framing protections. | Apply no-referrer, no-store, nosniff, frame denial and a restrictive permissions policy to server responses. |
| Medium | Admin role RPC allowed arbitrary role lookups. Login silently fell back to couple dashboard when role check errored. | Self-only user role lookup, server role checks retained, and visible login retry on lookup failure. |
| Medium | Billing | Retired. The former webhook responds with 404 and no subscription APIs remain. |
| Medium | Photo validation | Server verifies membership, file signature, type, 8 MiB size and 48 MP decode limit. Re-encodes still photos to WebP without EXIF. Migration 0009 closed direct writes after rollout. Scheduled orphan reconciliation remains open. |
| Medium | Admin authorization and script policy | Admin loaders, server functions and site creation require TOTP verification. SSR issues per-request nonces. Complete independent administrator browser enrollment and recovery testing. |
| Low | Marketing claims and auth button imply Google login and outbound messaging that require provider setup. | Configure Google OAuth and branded SMTP, verify delivery, and align copy with enabled capabilities. |
| Low | Brand consistency | Nupitals confirmed and applied to all public and account pages. Legacy calendar UIDs remain stable. |

## Production database checks

- 18 public tables, all with RLS enabled. Public tables have no anonymous or unrestricted policies.
- Wedding dashboard membership checks at both read and write policies. Foreign references are validated by cross-wedding child triggers.
- Private wedding-photos bucket exists. Storage access is scoped by wedding path.
- Owner account confirmation and administrator role verified. Role lookup and owner revocation protection tested without revealing its UUID.
- Six SECURITY DEFINER RPC advisory warnings are expected for callable operations (wedding creation, accepting invites, member/role/plan checks and slug availability). Keep grants narrowly scoped and review each change.

## Verification (last application audit: 2026-12-10)

The build pipeline runs the Vitest suite, TypeScript, production build, dependency audit and smoke tests for public marketing pages, sign-in, password reset, asset serving and the disabled billing endpoint. Dependency audit results need separate review even if the build succeeds. CI run 48628350922 passed 33 tests in six files, build, typecheck and public smoke checks. Non-blocking Bun audit reported three development-tool transitive advisories: ws (high), esbuild (moderate), minimatch (low). Patch compatible dependencies, regenerate the lockfile and rerun audit plus CI; these findings are not closed.

The signed-in page inventory includes onboarding, dashboard overview, website, guests, events, RSVPs, seating, invitations, settings, premium, admin overview, site list, site detail, message activity and team. Guest routes include the published wedding and page variants, personal invitation, and password-protected flow.

Outstanding test matrix: use owner and separate ordinary couple accounts, verify direct access to all admin server endpoints is denied for the couple, exercise each dashboard page and wedding preview on desktop/mobile, verify photo upload and cross-tenant denial, publish and submit a guest RSVP, test recovery and confirmation on a second device, and download CSV exports in Excel. Test real email and payment flows only after their provider configurations are complete.

## Launch gates and follow-up

See [roadmap.md](../roadmap.md) for prioritized remediation; [status.md](status.md) tracks evidence. No commercial launch or real sensitive guest data until the P0 guest privacy, rate-limit, transaction and cross-tenant gates are accepted. Review public repository history for leaked credentials without copying any secrets into documentation; rotate any exposed credentials and coordinate history changes with owner. Verify backups, restore, logging/alerting and retention/deletion policies. Keep checkout disabled and do not promise email functionality not yet configured.

## Pre-production verification, 2026-12-30

Updated the jsdom test environment and the transitive minimatch lock entry. A local Bun audit of the updated lockfile reported zero advisories. All seven SQL suites passed on a fresh local database, including cross-wedding denial, page-view permissions, invalidation of old analytics keys, and duplicate and early follow-up prevention. The guest site receives a write-only page-view identifier after publication and access checks. Analytics count visits, including repeats. Couples can read their own totals under RLS. Hosted database and browser acceptance remain open.

## Pre-production verification, 2027-01-01

The build and lint dependency chains now resolve js-yaml 4.3.3 for GHSA-2xrw-5p2q-h55j. The frozen install passed and Bun audit returned zero advisories. All nine SQL suites passed after migration 0026, including rollback of seating batches with an ineligible guest or insufficient capacity.
