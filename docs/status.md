# Project status — 2026-12-10

## Small planning features

All 25 changes are on `codex/rsvp-dashboard-polish`.

- **Guests (9)** — Accent-insensitive search, email search, guest-type filter, household sorting, clear filters, live result counts, visible-household CSV, duplicate label cleanup on save, and clipboard feedback.
- **Events (9)** — Schedule CSV, calendar download, venue map, duplicate-event draft, invitation search, select shown guests, clear shown guests, selected count, and duplicate meal choice cleanup on save.
- **RSVPs (7)** — Follow-up search, link-open filter, follow-up CSV, dietary filter by event, dietary CSV, meal-count CSV, and outstanding reply counts by household.

All 47 tests passed, including 10 route tests that exercise the controls with seeded data, check CSV contents, and verify guest and event save payloads. The build, public-server smoke checks, and dependency audit passed. Production authenticated acceptance remains open.

## Development checkpoint — 2026-12-11

- Verified GitHub CI run [48631899509](https://github.com/walsh2232/nupitals/actions/runs/48631899509) and the successful deployment recorded for main at `4b58ab6`. The public home page returned HTTP 200.
- Branch `codex/rsvp-dashboard-polish` updates RSVP summaries to reflect current invitations and fixes misleading clipboard success feedback. Map links trim whitespace before generating a directions query.
- Calendar downloads now fold long UTF-8 lines and escape multiline descriptions. Imports in Apple Calendar and Outlook still need device testing.
- Local verification passed under Node 24 and Bun 1.3.14. All 37 tests, the production build, type checking and the public-server smoke checks passed.
- `bun audit` reported zero advisories after updating `ws`, `esbuild` and `minimatch`. Drizzle's migration check passed and a sample TypeScript schema generated identical SQL before and after the update.
- Production auth, guest RSVP changes, cross-tenant isolation and authenticated desktop/mobile acceptance remain open. Production auth verification needs isolated test accounts with independently accessible inboxes.

This is a handover checkpoint, not a live monitoring report. For the next session, check actual GitHub/Render status before code changes. Read AGENTS.md and relevant roadmap items; no need to repeat the migration or paste a long chat history.

## Completed milestones

- Standalone migration from Lovable; public GitHub main, Render Node service, fresh Supabase project (no legacy customer data needed).
- nupitals.com apex and www verified with HTTPS; www redirects to apex. IONOS mail records preserved.
- Production schema initialized and migrations through 0007 recorded; 18 public tables with RLS, no anonymous table policies, private photos.
- Master owner account confirmed and granted admin; private DB protection against delegated revocation verified. No password or owner UUID stored in code.
- Shared /auth login routes admins to /admin; customers to /dashboard/onboarding, subject to pending partner invite.
- Security changes: partner invite atomic recipient verification, role checks, owner protection, salted guest password hash, cache segregation, CSV injection guard, security headers; audit written.
- Owner confirmed Supabase Auth Site URL and allowlist set to production; new email link tests pending.

## Last verified evidence

| Item | Evidence |
| --- | --- |
| Application security commit | [0a0cbbe](https://github.com/walsh2232/nupitals/commit/0a0cbbe8fa3a1f4a720a8306c0cfb5cf174b7ee6) |
| CI for application | [Run 48628350922](https://github.com/walsh2232/nupitals/actions/runs/48628350922) passed; 33 tests / 6 files, build, typecheck and public server smoke |
| Render | Security commit deployed successfully (dep-dcdfqjflk1mc7391fseg); prior HTTPS verified |
| Dependency audit | Non-blocking: three development-tool advisories open (ws, esbuild, minimatch) |
| Subsequent docs checkpoint | [64c32e3](https://github.com/walsh2232/nupitals/commit/64c32e3531bd9cb16e6b8e935e162d5380881eba), Auth URL configuration recorded |
| Remaining validation | Full authenticated, independent-account desktop/mobile E2E not completed; commercial readiness not certified |

## Next coherent work units

1. Verify live authentication including recovery/confirmation on mobile and role-based routing; use authorized isolated test accounts, not owner's password.
2. Address P0 guest privacy, durable abuse protection and transactional writes; test cross-tenant isolation.
3. Implement admin Add Site with validated ownership assignment, secure RPCs and regression tests.
4. Set up branded Auth email/SMTP, verify deliverability; keep guest sends disabled until configured.
5. Finish full end-to-end suite, remaining security findings and commercial launch readiness.

See [roadmap](../roadmap.md) for all priorities, [architecture](architecture.md) for file map, [deployment](deployment.md) for operations, [security audit](security-audit.md) for remediation, and [decisions](decisions.md) for rationale. Update this checkpoint after meaningful milestones: record commit, CI/deploy evidence, applied migrations and next actionable task; distinguish configured from tested.
