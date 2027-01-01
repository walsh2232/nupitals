# Project status — 2026-12-19

This is a handover checkpoint, not a live monitoring report. For the next session, check actual GitHub/Render status before code changes. Read AGENTS.md and relevant roadmap items; no need to repeat the migration or paste a long chat history.

## Completed milestones

- Standalone migration from Lovable; public GitHub main, Render Node service, fresh Supabase project (no legacy customer data needed).
- nupitals.com apex and www verified with HTTPS; www redirects to apex. IONOS mail records preserved.
- Production schema initialized and migrations through 0010 recorded; 18 public tables with RLS, no anonymous table policies, private photos.
- Master owner account confirmed and granted admin; private DB protection against delegated revocation verified. No password or owner UUID stored in code.
- Shared /auth login routes admins to /admin; customers to /dashboard/onboarding, subject to pending partner invite.
- Security changes: partner invite atomic recipient verification, role checks, owner protection, salted guest password hash, cache segregation, CSV injection guard, security headers; audit written.
- Owner confirmed Supabase Auth Site URL and allowlist set to production; new email link tests pending.

## December 10 baseline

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
2. Test independent account isolation, admin authenticator enrollment and dashboard bulk saves.
3. Verify the deployed Add Site screen with an authorized admin and a confirmed owner.
4. Set up branded Auth email/SMTP, verify deliverability; keep guest sends disabled until configured.
5. Finish full end-to-end suite, remaining security findings and commercial launch readiness.

See [roadmap](../roadmap.md) for all priorities, [architecture](architecture.md) for file map, [deployment](deployment.md) for operations, [security audit](security-audit.md) for remediation, and [decisions](decisions.md) for rationale. Update this checkpoint after meaningful milestones: record commit, CI/deploy evidence, applied migrations and next actionable task; distinguish configured from tested.

## December 19 implementation checkpoint

Based on main 4b58ab6. Personal links now gate household replies. Invitation-only events stay off public schedules and appear with maps and calendar links on the household form. Home supports multiple named external gift registries and funds. Google sign-in stays hidden unless VITE_GOOGLE_OAUTH_ENABLED=true at build time. No migration required. See [Joy comparison](joy.md). Local verification covers 39 tests, production build, type checking, smoke checks and dependency audit. CI and live acceptance are separate.

## December 19 database recovery and follow-up

GitHub 86b1420 passed CI and went live on Render. Resumed inactive Supabase and confirmed the previous eight migrations and 18 public tables. Applied and journaled 0008, regenerated types, verified nine journal entries and reran scripts/tests/guest-operations.sql with rollback. Checked role denial, owner assignment and isolation, failed writes, repeat saves and password throttling. No test weddings retained.

The follow-up includes Add Site, optional contact collection and CSV, transaction-backed replies and rate limits. Local checks passed with 40 tests, build, typecheck and production smoke. Validate fresh mobile email links, MFA, photo access and full browser workflows separately. Third-party sender and payments remain disabled.

8145c8a passed GitHub CI and reached Render live. Chromium at 390 and 1440 pixels verified public pages, signup and signed-out dashboard/admin redirects. A click before hydration could miss recovery. The follow-up uses URL-backed auth modes and passed local browser navigation checks at both widths with JavaScript enabled and disabled. Form submission still requires JavaScript.

The live password-protected guest test used two isolated households at 390 and 1440 pixels. The private brunch appeared only for its invitee. Both households created and edited replies. Verified three response records and two contact answers and removed the temporary wedding. Auth navigation change 07466ce passed CI. Public name confirmed as Nupitals. Keep calendar UIDs stable for prior imports.

76aba8c passed branding CI. Photo hardening adds migration 0009 to remove direct upload and update policies after rollout. Validate stored files through the new authenticated server function. Local suite covers JPEG conversion, metadata removal, oversized and disguised files. Existing private storage reads and deletes are unchanged.

## December 19 security verification

Photo release ab98f8d passed CI and reached Render. Applied 0009 and confirmed the private bucket retains only scoped read and delete policies for direct use. A temporary ordinary account completed sign-in, onboarding, private photo save, denial from admin, eight dashboard routes at mobile width and sign-out. Supabase authenticator enrollment and challenge returned aal2 and totp for that account. Production 0010 rejected the password-only fixture and allowed the verified admin fixture inside a rollback. Owner enrollment is private and pending. Local production checks passed 43 tests, build, typecheck, public smoke and auth navigation with a nonce CSP at two widths.

## Free launch

Admin MFA and CSP c6f28d7 passed CI and went live. Ordinary customer tests also confirmed registry persistence, optional mailing address questions and cross-tenant denial of private photo reads.

The user retired paid tiers. All nine designs, seating and optional branding are available to all couples. Prepared invitations include printable household QR cards. Migration 0011 requires an empty plan history and keeps membership checks. Apply after the app release. Verified locally with 40 tests, build, typecheck, smoke and clean dependency audit. The retired billing tests were removed. See docs/joy.md for product gaps.

## Free release verification and follow-ups

8cfd771 passed CI and reached Render. Verified all nine designs, saved Noir, household QR generation, print isolation and member seating on the live site. Confirmed zero plan records before retiring the unused plan objects. Migrations 0011–0013 applied and generated database types refreshed. Supabase rollback tests verified member seating, cross-tenant denial, multi-record saves and failure rollback. Contact questions can be conditional, spreadsheet exports retain household grouping and messages can target event invitees, attendees and outstanding replies.

See docs/local-ai.md for the optional offline assistant.


## Password recovery follow-up — 2026-12-20

- Reconciled the recovery fix with the current free release and admin authenticator flow. A failed recovery callback does not fall back to a stored session; visitors can open the reset request form directly.
- CI smoke checks cover sign-up, direct reset request and the reset loading state on the built app. Component tests cover rejected callbacks and reset form submission with a mocked provider.
- Fresh signup and recovery email delivery, real mobile links and owner authenticator enrollment remain unverified. Use an authorized non-admin inbox for email acceptance tests; do not use the platform owner's credentials.

## December 20 review and local assistance

Reviewed Dot PRs 1–7 at their submitted heads. Each passed independent test, build, typecheck and smoke checks. The combined review tree matched merged main e4eccf8 exactly. [Combined CI](https://github.com/walsh2232/nupitals/actions/runs/50656160436) passed. The final local suite passed 69 tests in 14 files with no Bun audit findings. Live 9c4325c checks covered separate same-name households, conditional questions and event reminder preparation without sending mail.

The optional local helper uses LM Studio with Gemma 4 E4B and a 30-minute idle unload. Tested a review, a test draft and a mobile QA plan. Reports remain private to the machine. The test draft needed corrections and duplicated existing coverage, so it was excluded. See [local assistance](local-ai.md).

## Account delivery and sign-in

Copilot PR #9 adds reviewed Supabase confirmation and recovery templates. Apply the HTML in Supabase Auth when configuring SMTP. The files alone do not activate delivery. IONOS MX and US SPF records were present. No guest sends enabled. The login form supports requesting another confirmation after signup or unconfirmed login. Google visibility follows live Supabase Auth settings unless explicitly disabled with VITE_GOOGLE_OAUTH_ENABLED=false. Google was disabled at the provider check. Live inbox and OAuth acceptance remain pending.

Google availability and confirmation retries passed [CI](https://github.com/walsh2232/nupitals/actions/runs/50799185122). Render served 5815490. A mobile check observed the disabled Google setting, hidden button, usable email login and sanitized callback error. Copilot PR #11 added email readiness for selected households, including shared addresses outside the audience. Reviewed the selection against migration 0012. Failed callbacks now defer role routing and pending invitations until a successful retry. Local regression coverage includes admin MFA, customer routing, role lookup failure and invitation retention. Live OAuth, mailbox setup and real delivery remain pending.

The callback fix passed [CI](https://github.com/walsh2232/nupitals/actions/runs/50804868494) and Render reported 3c286ab live. PR #13 adds household email previews and an HTML and text renderer. Review found long URLs overflowed on mobile and an inert frame prevented scrolling. The revised visual preview omits the link destination and wraps long text. A 315px browser fixture with the production CSP loaded no external resources. The plain-text version contains the household's private link. This does not activate delivery.

## Registry and gifts

Migration 0014 adds `registry_items`, `gifts`, `weddings.currency` and a hidden Registry page per wedding. Couples manage gifts and funds under `/dashboard/registry`; guests claim through `claimGift`/`undoGift` in `src/lib/public-site.server.ts` (service role only, rate limited, site password enforced). Guests never receive giver names, and a fund's payment note is returned only after a contribution. Verified locally: unit and component tests, `scripts/tests/registry.sql` (RLS, cross-tenant denial, quantity limits, undo rules) and an SSR check of a seeded registry page against local Supabase. Pending: apply 0014 to production, signed-in browser acceptance on desktop and mobile. No payments are processed; funds point to the couple's own payment link.

## Guest contributions

Local migration 0015 adds guestbook notes, songs and photo moderation. Only approved posts on visible pages are sent to guests. Tested the three SQL suites against local Supabase, 128 Vitest tests, build, typecheck and public HTML for the seeded guest pages. Mobile and desktop browser acceptance and hosted deployment are pending.

## Planner

Migration 0016 applied locally. The planner includes a wedding-date checklist, budget, payment ledger, vendors and venue-local timeline. The dashboard shows overdue and upcoming deadlines. Planner exports dated open records to private calendar files with venue-local times for the wedding-day schedule. Cross-wedding and anonymous access checks passed along with 130 tests, build and typecheck.

## Travel, story and guest contact details

Migration 0017 applied locally. Contact collection uses a hidden-by-default direct link and separate private inbox, with an explicit household import and address export. Verified local SQL isolation and import, plus server-rendered sample travel, milestones, contact form and photo page, 130 tests, build and typecheck.

## Guest site languages, activity and notes

Applied 0018 and 0019 locally. Guests can switch to Spanish when enabled on Home. Couples provide page translations, with original text as fallback. The editor also supports public event and registry text. Private invitations, custom questions and guest submissions retain their original wording. The dashboard counts page views by day and page for a rolling 30 days. The registry saves editable thank-you drafts. Local checks passed for 131 tests, six SQL suites, build and typecheck.

## RSVP reminders and sharing

Applied 0020 and 0021 locally. Preparation requires a published site with an open RSVP deadline. A reminder appears on the dashboard when due. Preparing it locks the reminder, checks current event invitations and replies, and creates one batch of personal links for households with outstanding replies. Couples can filter by name, email or sharing status and mark individual messages shared. Supported devices can use the system share sheet. Provider delivery, delivery receipts and scheduled email still require sender configuration and verification.

## Pre-production integration — 2026-12-31

Applied 0022 (event check-in), 0023 (vendor quotes), 0024 (shared child validation) and 0025 (recorded arrivals after RSVP changes) locally. A disposable database with Supabase auth and storage schemas bootstrapped all 26 journal entries and passed all nine SQL suites. The integrated build passed 170 tests, typecheck, production build and Bun audit.

Chrome checks at 1440 × 1000 and an emulated 390 × 844 covered the sample wedding, check-in and undo, roster and catering CSVs, print visibility of place cards, guest import warning, cancellation and save, changing a selected vendor quote, and photo moderation and download. Local Supabase checks used two weddings and a signed-out client. Approved WebP and ZIP contents matched the original stored images. Pending and hidden photos stayed off the guest page. Private object access and moderation were denied to unrelated and signed-out users.

Review flagged that arrival writes use an owner-privileged RPC. The current function authorizes the caller by locking their wedding membership and keeps arrival and revision updates atomic. Direct writes are denied. Changing it to the existing caller-RLS pattern requires new enforcement for direct writes and remains a review decision.

## Seating preview — 2027-01-01

Existing assignments remain visible and count against capacity after an invitation is withdrawn. Fill tables opens a review of proposed seats and split households. Couples can keep households together, cancel the plan or save the additions in one transaction. Migration 0026 checks current invitations, replies and table capacity under caller RLS. Two concurrent local clients contested the last seat and only the first reservation committed.

Chrome at 1440 × 1000 and emulated 390 × 844 verified six displayed occupants, five additions, an existing seat marked “Already seated”, the household option, cancellation, save and CSV export. A fresh local database bootstrapped 27 migrations and passed all nine SQL suites. All 173 tests, the production build, typecheck, frozen install and Bun audit passed.

## Guest itinerary — 2027-01-01

The RSVP confirmation and personal invitation show accepted events in venue time, including after the deadline. Guests can filter by household member. The calendar download includes only scheduled events and omits guest details. The export uses the existing two-hour event duration.

All 176 tests, nine SQL suites, production build, typecheck and Bun audit passed. Component tests covered Spanish, a withdrawn invitation, a failed change followed by a successful save, directions and calendar contents. Chrome rendered sample confirmation markup at 1440 and 390 pixels wide. Live calendar app imports and hosted RSVP acceptance remain pending.

Production still needs migrations 0014 through 0026 in order, a private wedding-photos bucket check, hosted acceptance and Render verification. Full browser coverage of account recovery, admin and other routes remains pending.
