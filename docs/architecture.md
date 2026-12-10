# Architecture and code map

Nupitals is a multi-tenant wedding website/planning SaaS. Standalone React + TypeScript + TanStack Start, Vite, Tailwind CSS/Radix UI, TanStack Router/Query, Nitro Node SSR, Supabase Auth/Postgres/Storage and Drizzle migrations. Public site is hosted on Render; GitHub Actions builds and tests. See [deployment](deployment.md) for operational details.

## Runtime and trust boundaries

```mermaid
flowchart TD
  U["Guest or signed-in user"] --> R["Render Node / TanStack Start"]
  R --> G["Guest and admin server functions"]
  U --> B["Supabase browser client"]
  B --> D["Postgres RLS / private storage"]
  G --> S["Server-only privileged client"]
  S --> D
```

- Browser client uses publishable project configuration and authenticated session; dashboard reads/writes use membership RLS. Never expose the service-role key.
- Guest requests use validated public-site server functions (publication, password and household access); no anonymous table policy. Current name lookup and rate limiting have outstanding audit risks.
- Admin endpoints authenticate and verify role before privileged reads/writes; protected master-owner registry is private. Route guards are UX, not authorization.
- Wedding creation uses the create_wedding RPC; children checked against parent wedding. Private photos stored by wedding UUID and signed on read.
- Shared SiteData and theme tokens drive identical public and preview components; event times are venue wall-clock encoded/formatted in UTC.

## Route map

| URL | File under src/routes/ |
| --- | --- |
| /, /designs, /pricing | index.tsx, designs.tsx, pricing.tsx |
| /auth, /reset-password | auth.tsx, reset-password.tsx |
| /invite/$token | invite.$token.tsx |
| /w/$slug and page variants | w.$slug.tsx, w.$slug.index.tsx, w.$slug.$page.tsx |
| /onboarding | _authenticated/onboarding.tsx |
| /dashboard | _authenticated/dashboard.tsx and dashboard.index.tsx |
| /dashboard/{website,guests,events,rsvps,seating,messages,settings,premium} | _authenticated/dashboard.*.tsx |
| /admin, /admin/weddings, /admin/weddings/$weddingId, /admin/messages, /admin/team | _authenticated/admin*.tsx |
| /api/public/revolut-webhook | api/public/revolut-webhook.ts (disabled by default) |

Root: __root.tsx; authenticated layout: _authenticated/route.tsx. File-based routing; never edit generated routeTree.gen.ts manually.

## File map

| Concern | Files |
| --- | --- |
| Routing/runtime | src/router.tsx, src/start.ts, src/server.ts, vite.config.ts |
| Auth/session | src/integrations/supabase/{browser,session,config,admin.server}.ts, src/hooks/use-signed-in.tsx, auth/reset routes |
| Wedding data | src/hooks/use-wedding.ts, use-wedding-data.ts; drizzle/migrations/; src/integrations/supabase/types.ts |
| Guest access | src/lib/public-site.functions.ts, public-site.server.ts |
| Shared wedding renderer | src/components/site/{WeddingSite,RsvpForm,site-context}.tsx, src/lib/site-types.ts, themes.ts, wedding-head.ts |
| Pure business logic | src/lib/wedding-rules.ts, admin-rules.ts, billing-rules.ts, plans.ts |
| Platform admin | src/lib/admin.functions.ts, admin-queries.ts; admin routes |
| Photos | src/lib/photos.ts; private wedding-photos bucket |
| Billing | src/lib/billing.functions.ts, billing.server.ts; docs/revolut-payments.md |
| Design | src/styles.css, src/components/ui/, src/assets/*.asset.json |
| Tests | src/test/*.test.ts(x), vitest.config.ts |
| DB | drizzle/migrations/ and meta/_journal.json; scripts/bootstrap-db.mjs (new projects only) |
| Build/hosting | package.json, bun.lock, .bun-version, render.yaml, .github/workflows/ci.yml |

Auth: /auth handles sign-in/signup/recovery request, pending partner invite takes precedence, otherwise role routes admin or dashboard. New couples proceed to onboarding. Recovery returns through shared auth. Supabase handles email confirmation; provider configuration and verification are outstanding where documented.

Data schema: weddings, memberships, guest/household/event/RSVP data, invitations/messages, plans/seating and user roles; inspect the SQL migrations for authoritative columns and policies; generated Supabase types describe the client schema. drizzle/schema.ts is intentionally empty. Do not infer permissions from UI. Production baseline through migration 0007.

Current limitations: default Supabase email branding, unverified production email links after URL fix, Google and billing provider setup incomplete, free Render cold starts, no scheduled jobs, inherited Everly text, no comprehensive authenticated E2E suite. See roadmap and audit rather than re-discovering these each session.
