# Original wedding platform product brief

**Historical requirements, not current implementation or launch status.** Refer to [roadmap](../roadmap.md), [status](status.md) and [architecture](architecture.md) for current facts. Domain and hosting are configured; guest email, Google provider verification and payment activation remain pending. Seating and premium code have since been added, with acceptance testing outstanding.

## Overview

A place where couples sign up in a minute, build their own wedding website, manage their guest list, collect RSVPs, and send save the dates, invitations and updates by email. Guests need no account: they visit the couple's site and reply there.

The gift registry is left out of this first version, as you chose.

## Who uses it

- Couples: sign up, build and manage everything from a private dashboard. Both partners can share one wedding.
- Guests: visit the couple's public wedding site, read the details and RSVP without signing up.

## What couples can do

### 1. Sign up and get started
- Sign up with email and password, or with Google.
- Forgot-password and reset-password pages.
- A short welcome flow: both names, wedding date (or "not decided yet"), location, and a personal web address such as /w/emma-and-noah.
- A starter site is created automatically, so the couple sees a real wedding site straight away.
- Invite the partner by email to co-manage the wedding.

### 2. Wedding website builder
- Pages: Home, Our Story, Schedule, Travel and Stay, Wedding Party, Photos, FAQ, RSVP.
- Turn pages on or off, reorder them, and edit text, photos and events.
- A set of designs (around 6 at launch) with a choice of colors and fonts; switching design keeps all content.
- Countdown to the wedding day on the home page.
- Live preview for phone and computer while editing.
- Privacy: public, protected by a guest password, or hidden from search engines.
- Publish and unpublish.

### 3. Guest list and RSVP
- Add guests one by one or import a spreadsheet (CSV).
- Group guests into households, add plus-ones and children, and label them (family, friends, work).
- Several events per wedding (welcome dinner, ceremony, reception, brunch), with a choice of who is invited to each.
- RSVP questions: attending or not per event, meal choice, dietary needs, and the couple's own questions.
- Guests find themselves by name on the wedding site and reply for their whole household.
- RSVP deadline, and guests can change their reply until then.
- Dashboard totals: invited, attending, declined, awaiting reply, meal counts.
- Export the guest list and replies as a spreadsheet.

### 4. Invites and guest messages
- Save the dates and digital invitations in designs matching the wedding site.
- Send by email to all guests, to a label, or to those who have not replied.
- Each email carries a personal link that opens the guest's RSVP directly.
- Free-form updates and reminders ("RSVP closes Friday").
- See who was sent what, and who opened their RSVP link.

### 5. Marketing pages
- A home page that explains the product, shows example wedding sites, and leads to sign up.
- A gallery of the available designs.

## Build order

1. Look and feel, marketing home page, sign up, sign in and password reset.
2. Welcome flow and the couple's dashboard.
3. Website builder and the public wedding site with designs and privacy.
4. Guest list, events, spreadsheet import and export.
5. RSVP on the public site and the reply totals.
6. Save the dates, invitations and guest emails.
7. Partner invitation, final checks on phone and computer.

Each step leaves the app usable, so you can try it as it grows.

## What I need from you along the way

- A name for the product (I will use a working name until then).
- A domain you own to send guest emails from, needed for step 6. Until it is connected, invitations can be previewed and their personal links copied, but not emailed.
- Whether new couples must confirm their email before signing in. The default is yes; switching it off makes sign-up faster.

## Technical details

- The app uses TanStack Start and Supabase for the database, sign-in and photo storage.
- Sign-in: email/password plus Google through Supabase Auth; `/reset-password` as a public route; dashboard routes under a signed-in layout.
- Routes: `/` marketing, `/designs`, `/auth`, `/reset-password`, `/onboarding`, `/dashboard/*` (website, guests, events, rsvps, messages, settings), `/w/$slug` and `/w/$slug/$page` for public wedding sites, `/w/$slug/rsvp` with an optional guest token.
- Tables (each with grants and row-level security in the same migration):
  - `profiles` (linked to auth users, created by trigger)
  - `weddings` (names, date, location, unique slug, design, colors, privacy mode, guest password hash, published flag)
  - `wedding_members` (which accounts manage a wedding; access checks go through a security-definer function)
  - `site_pages` (type, order, visible, content as JSON)
  - `events` (name, time, place, order)
  - `households`, `guests` (name, email, labels, plus-one of, private RSVP token)
  - `event_invites` (guest x event, reply, meal choice)
  - `rsvp_questions`, `rsvp_answers`
  - `messages`, `message_recipients` (send status, link opened)
- Access rules: couples read and write only their own wedding's rows. Guest data is never readable by signed-out visitors directly. Public pages load through server functions that return only published content and check the guest password.
- RSVP without an account: a server function looks up a household by exact name match or by personal token and returns only that household; another validates and saves the reply. Inputs validated with zod; the deadline enforced on the server.
- Photos: a storage bucket with per-wedding folders.
- Email: A future email provider with a connected sender domain; sends recorded per recipient.
- SEO: per-wedding title, description and share image; `noindex` when the couple hides the site from search.
- Tests: slug uniqueness and format, RSVP deadline enforcement, household lookup returning only the matching household, reply totals, CSV import mapping.

## Optional ideas (not in this version)

- Gift registry with links or cash funds.
- Seating chart and table planner.
- Guest photo sharing during the wedding.
- Custom domains for wedding sites.
- Text-message reminders.
- Paid plans for premium designs.
