# Nupitals product roadmap

Last reconciled: 2026-12-10. This is the task backlog, not proof of production acceptance. Checked items mean implemented/configured; outstanding verification is listed separately. See [status](docs/status.md) for evidence and [security audit](docs/security-audit.md) for launch risks.

## P0 — launch readiness

- [x] Remove Lovable dependency; publish standalone app to GitHub and Render.
- [x] Initialize fresh Supabase database and private photo storage.
- [x] Verify apex HTTPS and www redirect.
- [x] Configure master admin and protect against delegated revocation.
- [x] Unified login with role-based routing.
- [x] Configure production Supabase Site URL and redirect allowlist (owner confirmed).
- [ ] Verify fresh signup/confirmation, recovery, mobile links, admin/customer routing, logout and onboarding.
- [ ] Require stronger invitation ownership proof for guest RSVP; preserve accessible guest experience.
- [ ] Add durable rate limits and bound expensive public guest lookup/password operations.
- [ ] Make RSVP and other multi-step writes transactional, with validation and retry safety.
- [ ] Test tenant isolation, admin server endpoints and private photo access with independent accounts.
- [ ] Complete desktop/mobile end-to-end tests across all routes; add repeatable automated coverage.

## P1 — product and hardening

- [ ] **Admin Add Site:** create a wedding from /admin/weddings, assign a verified intended owner and initial settings/publication state; reuse wedding creation validation and secure RPCs.
- [ ] Branded account confirmation and recovery emails; verified Nupitals sender, authenticated SMTP, deliverability testing; preserve existing mail DNS.
- [ ] Enforce administrator MFA.
- [ ] Server-enforced photo type/size/content checks and orphan cleanup.
- [ ] Restrictive CSP tested against required asset and auth flows.
- [x] Dependency vulnerability scanning in CI.
- [x] Resolve the flagged `ws`, `esbuild` and `minimatch` development-tool advisories.
- [ ] Review public Git history for credentials; establish monitoring, backups/restore drills, incident response, privacy retention and deletion procedures.
- [ ] Replace inherited Everly branding consistently after confirming desired brand.

## P2 — enhancements and commercialization

- [ ] Configure and test Google OAuth; align login UI with enabled providers.
- [ ] Guest invitation/update email sending only after verified sender setup (copyable personal links work today).
- [ ] Verify and polish calendar/map links, RSVP reply progress, dietary summary and follow-up lists.
  - RSVP totals, progress, follow-ups and dietary summaries now use current event invitations. Clipboard feedback reflects copy success or failure. Calendar downloads fold long UTF-8 lines and escape multiline text. Regression tests cover outstanding replies, removed invitations, calendar serialization and map URL encoding. Calendar imports on devices and authenticated desktop/mobile checks remain open.
- [ ] Finish premium feature acceptance: premium designs, remove guest-site branding, seating, pricing/upgrade and admin plan controls; code exists, production workflow not fully verified.
- [ ] Enable Revolut checkout only after configured merchant credentials, sandbox testing, idempotency/concurrency, verified webhooks, subscription lifecycle and reconciliation.
- [ ] Confirm commercial pricing (existing proposed $9/month), hosting capacity and operating readiness.

## Implemented baseline

- [x] Marketing, signup/sign-in/reset UI, onboarding and couple dashboard.
- [x] Shared wedding site and editor: six free designs, colors/fonts/photos, privacy, cover layouts and optional countdown.
- [x] Guests, households, plus-ones/children, events and CSV import/export.
- [x] Organizer search, filters, schedule exports, invitation selection tools and RSVP reporting from the [25-feature development batch](docs/status.md#small-planning-features).
- [x] RSVP UI: meals, dietary needs, custom questions, deadlines and totals.
- [x] Save-the-date/invitations/updates with copyable personal links.
- [x] Partner invitation flow with confirmed-recipient validation and atomic redemption.
- [x] Admin overview, searchable sites, site detail, message activity and staff access controls.
- [x] Automated tests, type checking, production build and public-route smoke tests.

Use P0 first; batch related P1 work where safe. Keep this file current as features are accepted; record blockers instead of marking incomplete work complete.
