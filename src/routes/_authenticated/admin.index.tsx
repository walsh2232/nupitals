import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarDays, Heart, Mail, Users } from "lucide-react";

import { Stat } from "@/components/Stat";
import { adminOverviewQuery } from "@/lib/admin-queries";
import { formatWeddingDate } from "@/lib/site-types";

export const Route = createFileRoute("/_authenticated/admin/")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminOverviewQuery),
  head: () => ({ meta: [
    { title: "Platform overview — Nupitals Admin" },
    { name: "description", content: "Overview of Nupitals couples, wedding websites, guests and RSVP activity." },
    { property: "og:title", content: "Platform overview — Nupitals Admin" },
    { property: "og:description", content: "Overview of Nupitals couples, wedding websites, guests and RSVP activity." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AdminOverview,
});

function AdminOverview() {
  const { data } = useSuspenseQuery(adminOverviewQuery);
  const { stats } = data;
  const responseRate = stats.households ? Math.round((stats.respondedHouseholds / stats.households) * 100) : 0;
  const publishRate = stats.weddings ? Math.round((stats.published / stats.weddings) * 100) : 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-[0.2em] uppercase text-muted-foreground">Nupitals at a glance</p>
          <h1 className="mt-1 text-4xl sm:text-5xl">Platform overview</h1>
          <p className="mt-2 text-sm text-muted-foreground">Monitor every wedding site and jump straight into what needs attention.</p>
        </div>
        <Link to="/admin/weddings" className="inline-flex items-center gap-2 text-sm font-medium text-primary underline underline-offset-4">Manage wedding sites <ArrowRight className="size-4" /></Link>
      </div>

      <section aria-label="Platform totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Wedding sites" value={stats.weddings} />
        <Stat label="Published" value={stats.published} />
        <Stat label="Guests" value={stats.guests} />
        <Stat label="Prepared messages" value={stats.messages} />
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-2xl">Publishing</h2><p className="mt-1 text-sm text-muted-foreground">{stats.drafts} draft {stats.drafts === 1 ? "site" : "sites"} still private</p></div>
            <span className="font-display text-4xl">{publishRate}%</span>
          </div>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${publishRate}%` }} /></div>
          <p className="mt-2 text-xs text-muted-foreground">{stats.published} of {stats.weddings} wedding sites are live</p>
        </div>
        <div className="rounded-lg border bg-card p-5">
          <div className="flex items-center justify-between gap-3">
            <div><h2 className="text-2xl">Household replies</h2><p className="mt-1 text-sm text-muted-foreground">{stats.respondedHouseholds} households have replied</p></div>
            <span className="font-display text-4xl">{responseRate}%</span>
          </div>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${responseRate}%` }} /></div>
          <p className="mt-2 text-xs text-muted-foreground">Across {stats.households} invited households</p>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-lg border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-4"><h2 className="text-2xl">Recently created</h2><Heart className="size-5 text-muted-foreground" aria-hidden="true" /></div>
          {data.recent.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No wedding sites yet.</p> : (
            <ul className="divide-y">
              {data.recent.map((wedding) => (
                <li key={wedding.id}><Link to="/admin/weddings/$weddingId" params={{ weddingId: wedding.id }} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-secondary/60">
                  <span className="min-w-0"><span className="block truncate font-medium">{wedding.partnerOne} &amp; {wedding.partnerTwo}</span><span className="text-sm text-muted-foreground">/w/{wedding.slug}</span></span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${wedding.published ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>{wedding.published ? "Live" : "Draft"}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border bg-card">
          <div className="flex items-center justify-between border-b px-5 py-4"><h2 className="text-2xl">Upcoming weddings</h2><CalendarDays className="size-5 text-muted-foreground" aria-hidden="true" /></div>
          {data.upcoming.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No upcoming wedding dates are set.</p> : (
            <ul className="divide-y">
              {data.upcoming.map((wedding) => (
                <li key={wedding.id} className="px-5 py-4"><Link to="/admin/weddings/$weddingId" params={{ weddingId: wedding.id }} className="font-medium hover:underline">{wedding.partnerOne} &amp; {wedding.partnerTwo}</Link><p className="mt-1 text-sm text-muted-foreground">{formatWeddingDate(wedding.weddingDate)}{wedding.location ? ` · ${wedding.location}` : ""}</p></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="grid gap-3 sm:grid-cols-3">
        <Link to="/admin/weddings" className="rounded-lg border bg-card p-5 transition-colors hover:bg-secondary/60"><Heart className="size-5 text-primary" /><h2 className="mt-3 text-xl">Manage sites</h2><p className="mt-1 text-sm text-muted-foreground">Search, review and publish wedding websites.</p></Link>
        <Link to="/admin/messages" className="rounded-lg border bg-card p-5 transition-colors hover:bg-secondary/60"><Mail className="size-5 text-primary" /><h2 className="mt-3 text-xl">Message activity</h2><p className="mt-1 text-sm text-muted-foreground">See invitations and updates prepared by couples.</p></Link>
        <Link to="/admin/team" className="rounded-lg border bg-card p-5 transition-colors hover:bg-secondary/60"><Users className="size-5 text-primary" /><h2 className="mt-3 text-xl">Team access</h2><p className="mt-1 text-sm text-muted-foreground">Grant or remove staff admin permissions.</p></Link>
      </section>
    </div>
  );
}
