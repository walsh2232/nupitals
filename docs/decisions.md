# Architecture decisions

Short decision log; update when an architectural choice changes. Dates are session dates, not release promises.

| ID | Decision | Rationale / consequence |
| --- | --- | --- |
| ADR-001 | Standalone GitHub repository, public by explicit owner choice; no Lovable runtime | Own development, history and deployment. Treat all Git contents as public; keep credentials and customer data out. |
| ADR-002 | Render Node runtime rather than GitHub Pages | The app requires server functions, privileged guest access and SSR; static hosting cannot provide these safely. GitHub Actions supplies CI; no cron needed today. Free instance for development, evaluate always-on before commercial launch. |
| ADR-003 | Supabase Auth, Postgres RLS, private storage | Managed identity and tenant isolation; dashboard uses authenticated browser client, not service role. New deployments start empty. |
| ADR-004 | Shared SiteData renderer and themes | Editor preview and public site must match; tokenized styles and container queries, not duplicate components. |
| ADR-005 | Server-mediated guest access and private photos | No anon table policies; validate publication, password and invitation ownership. Signed photo URLs and per-wedding paths. Strengthen guest access and rate limits before launch. |
| ADR-006 | Pure wedding rules and venue wall-clock UTC | Centralize validation/totals/CSV logic and regression tests; display venue times unchanged across viewer zones. |
| ADR-007 | Unified login and server-enforced platform roles | One authentication system; admin/customer routing is UX, server endpoints enforce role. Protect master owner from staff revocation in private schema; verified accounts for new grants. |
| ADR-008 | Append-only DB migrations and explicit production application | Drizzle journal tracks applied SQL; bootstrap is fresh-project-only. Deploying app code does not apply DB schema. |
| ADR-009 | Copyable guest links until email infrastructure ready | Avoid falsely promising delivery; configure authenticated SMTP and branded Auth templates separately before enabling emails. |
| ADR-010 | Billing disabled until production readiness | Keep proposed premium features separate from checkout activation; sandbox, idempotency, webhook verification and reconciliation are prerequisites. |
| ADR-011 | GitHub as project memory | AGENTS.md holds stable constraints; roadmap tracks tasks, architecture maps files, deployment is runbook, audit tracks risks, status records checkpoints. New sessions should read only relevant sections and avoid reconstructing context. |

All decisions above reflect the December 2026 migration and launch review. Revisit only when requirements or evidence change, documenting the replacement and migration implications.
