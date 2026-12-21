# Nupitals

Preserve published Git history. Keep private keys in the host environment and local credentials in ignored files. The generated router tree and database types are rebuilt by their respective tools.

## Project rules

- Wedding-site visuals come from `src/lib/themes.ts` applied as `--w-*` CSS variables on the site root; site components use only `w-*` token classes and container-query variants (`@xl:`, `@3xl:`), so the editor preview matches the public site at any width.
- The public site and the editor preview render the same components (`src/components/site/`) from a `SiteData` object; never fork them. Why: one source of truth for what guests see.
- Signed-out guest access goes only through `src/lib/public-site.server.ts` (admin client). No table has an anon policy. Why: guest lists must not be readable publicly; each function checks publication, guest password and household ownership itself.
- Dashboard pages read and write with the browser client under RLS (`is_wedding_member`); weddings are created only via the `create_wedding` RPC.
- Rules that decide validity or totals (web address, RSVP deadline, name lookup, invitations, totals, CSV mapping, audiences) live as pure functions in `src/lib/wedding-rules.ts` with tests in `src/test/wedding-rules.test.ts`.
- Event times are venue wall-clock times stored as if UTC and always formatted in UTC. Why: guests in other time zones must see the venue's time.
- Photos live in the private `wedding-photos` bucket under `<wedding id>/`; the database stores paths and viewing links are signed on read. Why: public buckets are blocked in this workspace.
- Guest emails are not sent yet (no sender domain). Do not add UI that promises an email; messages are prepared with personal links to copy.
- App media uses `src/assets/*.asset.json` CDN pointers, never raw image bytes in the repository. Why: faster delivery and a small source repository.
- Child records are validated by `check_wedding_child` to belong to the same wedding as their referenced records. Why: RLS on a child's wedding id alone cannot validate foreign keys.
- Platform-wide owner and staff admin pages live under `/admin` and read through `src/lib/admin.functions.ts`; every function must verify the authenticated admin role before loading the privileged client. Why: route guards alone do not protect server endpoints or other couples' data.

## Working efficiently

- Before a task, read this file and [docs/status.md](docs/status.md), then the relevant section of [roadmap.md](roadmap.md). Use [docs/architecture.md](docs/architecture.md) as a file map; consult [docs/decisions.md](docs/decisions.md), [docs/security-audit.md](docs/security-audit.md) and [docs/deployment.md](docs/deployment.md) only when relevant.
- GitHub is the source of truth. Inspect the current branch/working tree before edits; do not redo completed setup or overwrite unrelated changes. Prefer focused searches, existing components and small, coherent batches of related changes over whole-repository rereads or broad refactors.
- Use APIs/CLI and deterministic tests rather than repetitive browser navigation where practical. Keep progress reports brief; avoid repeated deployment polling and large handover prompts.
- Default to one shared /auth login. Successful sign-in routes admins to /admin and customers to /dashboard (onboarding if no wedding); preserve pending partner invitations and surface role-check errors.
- Require server-side authorization and database tenant isolation for every new privileged operation; test cross-tenant and anonymous denial. Keep protected platform-owner identity outside Git. Do not enable billing or outbound email before provider configuration and security verification.
- For code changes, run relevant regression tests, then `bun run test`, `bun run build` and `bun run typecheck` before pushing. Review `bun audit` results separately; CI currently does not block on audit findings. Do not commit generated secrets, test credentials, tokens, customer data or local build outputs.
- Append database migrations rather than changing applied migrations. Keep schema, generated database types and migration journal consistent; never run fresh-install bootstrap against production. Record applied migrations and verify them separately from application deployment.
- Commit completed changes and update affected roadmap/status/audit entries with evidence and remaining tests. Verify CI and Render after application changes; document if verification is pending. For a documentation-only change, verify the diff rather than rerunning unrelated local tests. Stop at a clean checkpoint if session allowance is low.

## Local assistance

When LM Studio is available on the user's Mac, delegate bounded review, QA planning, test drafts and documentation to `node scripts/local-ai.mjs` as described in docs/local-ai.md. Prefer a small explicit set of tracked project source files. Read the one-line summary first, then only relevant report excerpts. Verify findings before editing and run deterministic checks. Keep credentials, live data and deployment actions outside local model tasks. If unavailable, continue the main work without waiting for local inference.
