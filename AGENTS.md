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
