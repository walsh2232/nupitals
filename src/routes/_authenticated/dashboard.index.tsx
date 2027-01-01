import { PlannerDeadlines } from "@/components/PlannerDeadlines";
import { FollowUps } from "@/components/FollowUps";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";

import { CopyLinkButton } from "@/components/CopyLinkButton";
import { SiteInsights } from "@/components/SiteInsights";
import { Stat } from "@/components/Stat";
import { useWedding } from "@/hooks/use-wedding";
import { guestDataQuery } from "@/hooks/use-wedding-data";
import { formatWeddingDate } from "@/lib/site-types";
import { computeTotals } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  head: () => ({ meta: [
    { title: "Overview — Nupitals" },
    { name: "description", content: "Your wedding overview and reply totals." },
    { property: "og:title", content: "Overview — Nupitals" },
    { property: "og:description", content: "Your wedding overview and reply totals." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: Overview,
});

function Overview() {
  const wedding = useWedding();
  const { data } = useSuspenseQuery(guestDataQuery(wedding.id));
  const totals = computeTotals(
    data.guests.map((g) => g.id),
    data.events,
    data.invites,
    data.responses,
  );
  const address = typeof window === "undefined" ? "" : `${window.location.origin}/w/${wedding.slug}`;
  const steps = [
    { done: true, label: "Create your wedding website", to: "/dashboard/website" as const },
    { done: wedding.published, label: "Publish your site so guests can see it", to: "/dashboard/website" as const },
    { done: data.guests.length > 0, label: "Add your guests", to: "/dashboard/guests" as const },
    { done: data.events.some((e) => e.starts_at), label: "Set the time and place of your events", to: "/dashboard/events" as const },
    { done: data.households.some((h) => h.responded_at), label: "Collect your first RSVP", to: "/dashboard/messages" as const },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl sm:text-5xl">
          {wedding.partner_one} &amp; {wedding.partner_two}
        </h1>
        <p className="mt-1 text-muted-foreground">
          {formatWeddingDate(wedding.wedding_date)}
          {wedding.location ? ` · ${wedding.location}` : ""}
        </p>
      </div>

      <section className="rounded-lg border bg-card p-5">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">{wedding.published ? "Your site is live" : "Your site isn't published yet"}</p>
            <p className="truncate text-sm text-muted-foreground">{address}</p>
          </div>
          <CopyLinkButton variant="outline" size="sm" path={`/w/${wedding.slug}`} successMessage="Web address copied">
            <Copy aria-hidden="true" /> Copy
          </CopyLinkButton>
        </div>
      </section>

      <section aria-label="Replies">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Invited" value={totals.invited} />
          <Stat label="Attending" value={totals.attending} />
          <Stat label="Declined" value={totals.declined} />
          <Stat label="Awaiting reply" value={totals.awaiting} />
        </div>
      </section>

      <FollowUps />
      <PlannerDeadlines />
      <SiteInsights />
      <section>
        <h2 className="text-3xl">Next steps</h2>
        <ul className="mt-4 divide-y rounded-lg border bg-card">
          {steps.map((s) => (
            <li key={s.label}>
              <Link to={s.to} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 hover:bg-secondary/60">
                <span className={`flex size-6 items-center justify-center rounded-full border ${s.done ? "border-primary bg-primary text-primary-foreground" : "border-input"}`}>
                  {s.done ? <Check className="size-3.5" aria-label="Done" /> : null}
                </span>
                <span className={s.done ? "text-muted-foreground line-through" : ""}>{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
