# Nupitals

Nupitals is the source project for the Everly wedding planner. Couples create wedding sites and manage guest lists in a private dashboard. Guests visit `/w/<slug>` and reply through the same site. The marketing pages, dashboard, guest sites and API run together as one TanStack Start application.

Production domain: `nupitals.com` · Repository: [walsh2232/nupitals](https://github.com/walsh2232/nupitals)

## Local development

Use Node.js 24 and the Bun version in `.bun-version`. Copy `.env.example` to `.env.local` and supply the values from your own Supabase project. The Vite public URL and publishable key must belong to the same project as the server-side secret.

```sh
bun install --frozen-lockfile
bun run dev
```

Open the local URL printed by Vite. Add its exact `/auth` and `/reset-password` URLs to the development project's Auth redirect list. Production builds embed the two public settings. Rebuild when either changes. The server reads its privileged key from its runtime environment.

```sh
bun run test
bun run build
bun run typecheck
bun run start
```

## Where to work

| Area | Source | Responsibility |
| --- | --- | --- |
| Routing | `src/routes/`, `src/router.tsx` | File-based marketing, dashboard and wedding routes. Each server request gets its own query cache. |
| Wedding sites | `src/components/site/`, `src/lib/themes.ts` | Shared rendering for the editor preview and published sites. |
| Business rules | `src/lib/wedding-rules.ts`, `src/test/` | Invitations, dates, RSVP totals and guest imports. |
| Supabase | `src/integrations/supabase/` | Browser session, verified server requests, typed database clients. |
| Guest and admin access | `src/lib/public-site.server.ts`, `src/lib/admin.functions.ts` | Publication checks, household access, signed photo URLs and staff roles. |
| Billing | `src/lib/billing.server.ts`, `src/routes/api/public/revolut-webhook.ts` | Server-side Revolut subscription handling. Checkout defaults to off. |
| Database | `drizzle/migrations/`, `scripts/bootstrap-db.mjs` | Versioned SQL and fresh-project installation. The exported `drizzle/schema.ts` is empty. Use the SQL history as the schema reference. |
| Hosting | `.github/workflows/ci.yml`, `render.yaml` | Tests, build, type check, server smoke test and Node hosting configuration. |

Three stock photo URLs in `src/assets/*.asset.json` provide the marketing and theme images. Replace their `url` fields with your own CDN URLs to restore the original artwork. Couples' uploads use private Supabase Storage.

[Deployment, DNS and review findings](docs/deployment.md) · [Product roadmap](roadmap.md) · [Billing setup](docs/revolut-payments.md)

