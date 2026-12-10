# Roadmap

- [x] Look and feel, marketing home page, sign up, sign in, password reset
- [x] Welcome flow and the couple's dashboard
- [x] Website builder and public wedding site (six designs, colors, fonts, photos, privacy)
- [x] Guest list, households, children/plus-ones, events, CSV import/export
- [x] RSVP, meal choices, dietary needs, questions, deadline and totals
- [x] Save the dates, invitations and updates prepared with personal links to copy
- [x] Partner invitation link, phone and computer checks as a temporary test couple
- [x] Richer website editor: homepage cover layouts and optional countdown
- [x] Owner admin dashboard: platform overview, searchable wedding sites, per-wedding controls and message activity
- [x] Staff access controls: grant admin access to existing accounts and remove staff without locking yourself out
- [ ] Send invites and messages by email — waiting on the owner's sender domain; no sending code until it is configured
- [ ] Best free RSVP: calendar and map links for guests, reply progress, dietary summary and who-to-chase list
- [ ] Premium ($9 per month): Premium designs, no Everly line on the guest site, seating chart, pricing page, upgrade page
- [ ] Admins can give or remove Premium for a wedding
- [ ] Revolut checkout: written plan plus switched-off checkout code — waiting on the owner's Revolut Business merchant keys before it can be turned on
- [x] Publish the standalone app from walsh2232/nupitals and verify HTTPS on nupitals.com.

## Launch backlog

- [x] Configure the Supabase Auth Site URL and redirect allowlist for production confirmation and password recovery links (owner confirmed configuration).
- [ ] Verify fresh confirmation and password-recovery links on production, including mobile.
- [ ] Brand account confirmation, recovery and other authentication email templates with Nupitals identity and a verified sender. Configure authenticated SMTP and test delivery.
- [ ] Add an "Add site" action in /admin/weddings so a platform administrator can manually create a wedding and assign its intended owner, without bypassing the wedding creation rules.
- [ ] Configure and test Google sign-in for the production origin.
- [x] Protect the platform owner's administrator role from delegated admin revocation. Require verified accounts before granting admin.
- [ ] Require multi-factor authentication for privileged staff.
- [ ] Require stronger proof of invitation ownership for name-based RSVP access, and rate-limit public guest password and RSVP lookups.
- [ ] Make RSVP and other multi-step wedding changes atomic with database transactions.
- [x] Run dependency vulnerability scanning in CI.
- [ ] Production privacy, retention and incident-response procedures.

- [ ] Update vulnerable development-tool transitive dependencies flagged by CI (`ws`, `esbuild`, `minimatch`); regenerate the Bun lockfile and rerun the full build and audit.
