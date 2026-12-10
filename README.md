# Nupitals

Wedding website and planning SaaS: couples build a wedding site, manage guests and collect RSVPs through a private dashboard. Guests visit `/w/<slug>` and reply without an account. React/TanStack Start, Nitro Node server, Supabase and Render. Some existing UI still uses the inherited Everly name.

[Production](https://nupitals.com) · [Login](https://nupitals.com/auth) · [GitHub Actions](https://github.com/walsh2232/nupitals/actions)

## Start here

| Document | Purpose |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Required engineering instructions |
| [Project status](docs/status.md) | Current checkpoint, verified milestones and next work |
| [Roadmap](roadmap.md) | Prioritized feature and launch backlog |
| [Architecture](docs/architecture.md) | Runtime, route and source file map |
| [Deployment](docs/deployment.md) | Local environments, hosting, DNS, auth and migration runbook |
| [Security audit](docs/security-audit.md) | Security findings and acceptance gates |
| [Decisions](docs/decisions.md) | Rationale for architectural choices |

For a new development session, read AGENTS.md, status and the relevant roadmap section; consult other documents only where useful. The historical [product brief](docs/product-brief.md) describes original scope, not current implementation status. See [billing plan](docs/revolut-payments.md) for later payment activation.

## Local development

Use Node.js 24 and the Bun version in .bun-version. Copy .env.example to an ignored .env.local with credentials for your development Supabase project; use the same project for publishable and server-side configuration. Never commit secrets.

```sh
bun install --frozen-lockfile
bun run dev
bun run test
bun run build
bun run typecheck
bun audit
```

Open the URL printed by Vite. Configure exact local /auth and /reset-password redirects in development Auth. Public build-time settings require rebuilds when changed; the privileged key is runtime-only. Run `bun run start` after build for a production-like server.

Drizzle SQL migrations are the database source of truth; drizzle/schema.ts is intentionally empty. Bootstrap is only for fresh projects. Billing and guest email sending remain disabled pending provider configuration and launch verification. See the runbook for operations.
