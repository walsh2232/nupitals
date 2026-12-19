import { Link, createFileRoute, notFound, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ExternalLink, Mail, MapPin, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Stat } from "@/components/Stat";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { setAdminPremium, setAdminWeddingState } from "@/lib/admin.functions";
import { adminOverviewQuery, adminWeddingQuery } from "@/lib/admin-queries";
import { formatEventTime, formatWeddingDate } from "@/lib/site-types";

export const Route = createFileRoute("/_authenticated/admin/weddings_/$weddingId")({
  loader: async ({ context, params }) => {
    const result = await context.queryClient.ensureQueryData(adminWeddingQuery(params.weddingId));
    if (result.status === "not_found") throw notFound();
    return result;
  },
  head: ({ loaderData }) => {
    const names = loaderData?.status === "ok" ? `${loaderData.wedding.partnerOne} & ${loaderData.wedding.partnerTwo}` : "Wedding site";
    const title = `${names} — Nupitals Admin`;
    const description = `Manage ${names}'s wedding website, visibility and activity.`;
    return { meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ] };
  },
  component: AdminWeddingDetail,
  notFoundComponent: () => <div className="py-20 text-center"><h1 className="text-3xl">Wedding site not found</h1><Link to="/admin/weddings" className="mt-4 inline-block text-primary underline underline-offset-4">Back to wedding sites</Link></div>,
  errorComponent: AdminWeddingError,
});

function AdminWeddingError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return <div className="py-20 text-center"><h1 className="text-3xl">This wedding couldn't be loaded</h1><Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button></div>;
}

function AdminWeddingDetail() {
  const { weddingId } = Route.useParams();
  const { data } = useSuspenseQuery(adminWeddingQuery(weddingId));
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (data.status !== "ok") return null;
  const { wedding, stats } = data;
  const responseRate = stats.households ? Math.round((stats.respondedHouseholds / stats.households) * 100) : 0;

  async function update(patch: { published?: boolean; privacy?: "public" | "hidden" | "password" }) {
    setBusy(true);
    try {
      await setAdminWeddingState({ data: { weddingId, ...patch } });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminWeddingQuery(weddingId).queryKey }),
        queryClient.invalidateQueries({ queryKey: adminOverviewQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: ["admin", "weddings"] }),
      ]);
      toast.success("Wedding site updated");
    } catch { toast.error("We couldn't update this site. Please try again."); }
    finally { setBusy(false); }
  }

  async function setPremium(premium: boolean) {
    setBusy(true);
    try {
      const result = await setAdminPremium({ data: { weddingId, premium } });
      await queryClient.invalidateQueries({ queryKey: adminWeddingQuery(weddingId).queryKey });
      if (result.ok) toast.success(premium ? "Premium is on for this wedding" : "Premium is removed");
      else toast.error("This couple pays for Premium, so it can't be changed here.");
    } catch { toast.error("We couldn't change Premium. Please try again."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <Link to="/admin/weddings" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> All wedding sites</Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><div className="flex flex-wrap items-center gap-3"><h1 className="text-4xl sm:text-5xl">{wedding.partnerOne} &amp; {wedding.partnerTwo}</h1><Badge variant={wedding.published ? "default" : "secondary"}>{wedding.published ? "Live" : "Draft"}</Badge></div><p className="mt-2 text-sm text-muted-foreground">/w/{wedding.slug} · Created {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(wedding.createdAt))}</p></div>
        {wedding.published ? <Button asChild variant="outline"><Link to="/w/$slug" params={{ slug: wedding.slug }} target="_blank"><ExternalLink aria-hidden="true" /> Open guest site</Link></Button> : null}
      </div>

      <section aria-label="Wedding totals" className="grid grid-cols-2 gap-3 xl:grid-cols-4"><Stat label="Guests" value={stats.guests} /><Stat label="Households" value={stats.households} /><Stat label="Attending replies" value={stats.attending} /><Stat label="Managing accounts" value={stats.members} /></section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-6">
          <section className="rounded-lg border bg-card p-5">
            <div className="flex items-center justify-between gap-3"><div><h2 className="text-2xl">RSVP progress</h2><p className="mt-1 text-sm text-muted-foreground">{stats.respondedHouseholds} of {stats.households} households have replied</p></div><span className="font-display text-4xl">{responseRate}%</span></div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${responseRate}%` }} /></div>
            <div className="mt-5 grid grid-cols-2 gap-4 text-sm"><div><p className="text-muted-foreground">Individual replies</p><p className="mt-1 font-medium">{stats.responses}</p></div><div><p className="text-muted-foreground">Attending</p><p className="mt-1 font-medium">{stats.attending}</p></div></div>
          </section>

          <section className="rounded-lg border bg-card">
            <div className="flex items-center gap-3 border-b p-5"><CalendarDays className="size-5 text-primary" /><h2 className="text-2xl">Events</h2></div>
            {data.events.length === 0 ? <p className="p-5 text-sm text-muted-foreground">This couple hasn't added any events.</p> : <ul className="divide-y">{data.events.map((event) => <li key={event.id} className="p-5"><h3 className="font-display text-xl">{event.name}</h3><p className="mt-1 text-sm text-muted-foreground">{formatEventTime(event.starts_at)}</p>{event.venue || event.address ? <p className="mt-2 flex items-start gap-2 text-sm"><MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />{[event.venue, event.address].filter(Boolean).join(", ")}</p> : null}</li>)}</ul>}
          </section>

          <section className="rounded-lg border bg-card">
            <div className="flex items-center gap-3 border-b p-5"><Mail className="size-5 text-primary" /><h2 className="text-2xl">Recent messages</h2></div>
            {data.messages.length === 0 ? <p className="p-5 text-sm text-muted-foreground">No messages have been prepared.</p> : <ul className="divide-y">{data.messages.map((message) => <li key={message.id} className="p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-medium">{message.subject}</h3><Badge variant="secondary">{message.kind.replaceAll("_", " ")}</Badge></div><p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{message.body}</p><p className="mt-2 text-xs text-muted-foreground">{message.recipients} households · {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(message.createdAt))}</p></li>)}</ul>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="rounded-lg border bg-card p-5"><h2 className="text-2xl">Site controls</h2><label className="mt-5 flex items-center justify-between gap-4"><span><span className="block text-sm font-medium">Published</span><span className="block text-xs text-muted-foreground">Visible to invited guests</span></span><Switch checked={wedding.published} disabled={busy} onCheckedChange={(published) => void update({ published })} aria-label="Published" /></label><div className="mt-5 space-y-1"><Label htmlFor="admin-privacy">Privacy</Label><select id="admin-privacy" disabled={busy} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={wedding.privacy} onChange={(event) => void update({ privacy: event.target.value as "public" | "hidden" | "password" })}><option value="public">Public</option><option value="hidden">Hidden from search engines</option><option value="password" disabled={wedding.privacy !== "password"}>Guest password</option></select><p className="text-xs text-muted-foreground">A guest password can only be set or changed by the couple.</p></div></section>
          <section className="rounded-lg border bg-card p-5"><h2 className="text-2xl">Premium</h2><label className="mt-5 flex items-center justify-between gap-4"><span><span className="block text-sm font-medium">{data.plan.paid ? "Paid by the couple" : data.plan.premium ? "Given by Nupitals" : "Free plan"}</span><span className="block text-xs text-muted-foreground">Premium designs, no Nupitals line and the seating chart</span></span><Switch checked={data.plan.premium} disabled={busy || data.plan.paid} onCheckedChange={(premium) => void setPremium(premium)} aria-label="Premium" /></label></section>
          <section className="rounded-lg border bg-card p-5"><h2 className="text-2xl">Wedding details</h2><dl className="mt-4 space-y-4 text-sm"><div><dt className="text-muted-foreground">Date</dt><dd className="mt-1">{formatWeddingDate(wedding.weddingDate)}</dd></div><div><dt className="text-muted-foreground">Location</dt><dd className="mt-1">{wedding.location || "Not set"}</dd></div><div><dt className="text-muted-foreground">Design</dt><dd className="mt-1 capitalize">{wedding.theme}</dd></div><div><dt className="text-muted-foreground">RSVP deadline</dt><dd className="mt-1">{formatWeddingDate(wedding.rsvpDeadline)}</dd></div></dl></section>
          <section className="rounded-lg border bg-card p-5"><Users className="size-5 text-primary" /><h2 className="mt-3 text-2xl">Couple access</h2><p className="mt-1 text-sm text-muted-foreground">{stats.members} {stats.members === 1 ? "account manages" : "accounts manage"} this wedding. Their private guest names, contact details and replies remain in their own dashboard.</p></section>
        </aside>
      </div>
    </div>
  );
}
