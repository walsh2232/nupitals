# Nupitals product roadmap

Last reconciled: 2026-12-19. This is the task backlog, not proof of production acceptance. Checked items mean implemented/configured; outstanding verification is listed separately. See [status](docs/status.md) for evidence and [security audit](docs/security-audit.md) for launch risks.

## P0 — launch readiness

- [x] Remove Lovable dependency; publish standalone app to GitHub and Render.
- [x] Initialize fresh Supabase database and private photo storage.
- [x] Verify apex HTTPS and www redirect.
- [x] Configure master admin and protect against delegated revocation.
- [x] Unified login with role-based routing.
- [x] Configure production Supabase Site URL and redirect allowlist (owner confirmed).
- [ ] Verify fresh signup/confirmation, recovery, mobile links, admin/customer routing, logout and onboarding.
- [x] Require a personal RSVP link, including a paste option. Verify end-to-end with separate households.
- [x] Add durable rate limits and bound expensive public guest lookup/password operations.
- [x] Make RSVP transactional with validation and retry tests.
- [x] Save design and pages, household edits and imports, events and invitations, and prepared messages in transactions.
- [x] Test tenant denial and photo isolation using separate database identities. Verify ordinary account admin redirect.
- [ ] Complete a second independent signed-in account and administrator browser acceptance run.
- [ ] Complete desktop/mobile end-to-end tests across all routes; add repeatable automated coverage.
- [x] Keep wedding navigation visible on narrow screens and announce the current page, including on personal RSVP URLs. Covered by isolated route and preview tests.

## P1 — product and hardening

- [x] **Admin Add Site:** create a wedding from /admin/weddings, assign a verified intended owner and initial settings/publication state; reuse wedding creation validation and secure RPCs.
- [ ] Branded account confirmation and recovery emails; verified Nupitals sender, authenticated SMTP, deliverability testing; preserve existing mail DNS.
- [x] Require a verified authenticator session before administrative operations.
- [x] Validate, resize and strip metadata from server uploads and clean up failed batches.
- [ ] Reconcile abandoned uploads safely against saved sites.
- [x] Enforce a per-response script nonce and limit assets and connections to required origins.
- [x] Dependency vulnerability scanning in CI.
- [x] Update ws, esbuild, minimatch and semver and check the frozen lockfile.
- [ ] Review public Git history for credentials; establish monitoring, backups/restore drills, incident response, privacy retention and deletion procedures.
- [x] Apply the confirmed Nupitals brand to guest, customer and admin pages.

## P2 — free planning tools and growth

- [x] Built-in registry, gift reservations, funds, receipt tracking and editable thank-you drafts.
- [x] Guestbook, song requests, private photo uploads, moderation, DJ export and guest QR cards.
- [x] Date-based checklist, budget, payment history, vendors, deadline overview, day-of timeline and calendar exports.
- [x] Hotel blocks, things to do, milestones, livestream and private contact collection with explicit guest import.
- [x] Daily page views, optional English and Spanish guest pages, scheduled dashboard follow-ups and manual sharing status.
- [x] Review guest spreadsheet households and repeated contact details before saving.
- [x] Generate event catering lists and place cards, check in confirmed guests and export arrival times.
- [x] Compare vendor quotes, shortlist packages and select one per vendor separately from budget expenses.
- [x] Review photos in batches and export approved images as private WebP or ZIP downloads.
- [x] Review proposed seating by table, distinguish occupied seats, flag split households and optionally place only households that fit together.
- [x] Reopen a saved RSVP itinerary and download a calendar for each guest or the entire household.

- [ ] Configure and test Google OAuth. Login UI checks live provider settings and supports an explicit opt-out.
- [ ] Guest invitation/update email sending only after verified sender setup. Household email readiness, copyable personal links and individual prepared-email previews are available; previews do not send mail.
- [ ] Verify and polish calendar/map links, dietary summary and follow-up lists in live acceptance testing.
- [x] Recalculate household RSVP progress and follow-up recipients from current invitations after adding guests or events.
- [ ] Confirm hosting capacity and operating readiness.

## Implemented baseline

- [x] Marketing, signup/sign-in/reset UI, onboarding and couple dashboard.
- [x] Shared wedding site and editor: nine free designs, colors/fonts/photos, privacy, cover layouts and optional countdown.
- [x] Guests, households, plus-ones/children, events and CSV import/export.
- [x] RSVP UI: meals, dietary needs, custom questions, deadlines and totals.
- [x] Save-the-date/invitations/updates with copyable personal links.
- [x] Partner invitation flow with confirmed-recipient validation and atomic redemption.
- [x] Admin overview, searchable sites, site detail, message activity and staff access controls.
- [x] Automated tests, type checking, production build and public-route smoke tests.

Use P0 first; batch related P1 work where safe. Keep this file current as features are accepted; record blockers instead of marking incomplete work complete.

## Free product decision — December 19

- [x] Remove checkout, upgrade prompts, subscription states and administrator plan controls.
- [x] Include all designs, household seating, removable branding and printable QR invitations.
- [x] Explain the free offer and compare invitation options with Joy on /pricing.
