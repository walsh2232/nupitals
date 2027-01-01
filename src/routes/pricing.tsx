import { Link, createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Camera, ChartColumn, ClipboardList, Heart, MapPin, Mail, Palette, TableProperties, Users } from "lucide-react";

import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Everything is free — Nupitals" },
      { name: "description", content: "Plan your wedding with unlimited guests, all nine website designs, personal invitations, RSVPs and seating charts. No subscription or credit card required." },
    ],
  }),
  component: Included,
});

const features = [
  { icon: Palette, title: "A website in your style", body: "Choose any of nine designs. Set the colors and fonts, add your own photos and decide whether our name appears in the footer." },
  { icon: Users, title: "Unlimited guests", body: "Import a spreadsheet or build your list by household. Include children and plus-ones, and collect contact details with each reply." },
  { icon: Mail, title: "Personal invitations", body: "Prepare a save the date, invitation or update. Share a private link or print a personal QR card in your wedding design." },
  { icon: CalendarDays, title: "A schedule for each invitation", body: "Keep the rehearsal dinner off the public schedule. Invited households can view directions, save dates and reply for each event." },
  { icon: TableProperties, title: "A seat for everyone", body: "Set table capacities, fill seats by household and adjust them by hand. Export the seating plan and dietary needs for your venue." },
  { icon: ClipboardList, title: "Planning and budget", body: "Set a budget, log payments and manage your checklist, vendors and wedding day timeline." },
  { icon: Camera, title: "Guest contributions", body: "Collect guestbook notes, photo uploads and song requests. Choose which posts appear on your website." },
  { icon: MapPin, title: "Travel and language", body: "Add hotel blocks, booking deadlines, local recommendations and Spanish translations for your guests." },
  { icon: ChartColumn, title: "Website activity", body: "See which pages guests visit most over the last 30 days." },
  { icon: Heart, title: "Registries and funds", body: "List individual gifts, link a fund and track contributions and thank-you notes. Guests pay directly through your chosen provider, whose fees and terms may apply." },
];

function Included() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 py-14 sm:py-20">
        <header className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-medium uppercase tracking-[0.24em] text-blush">What’s included</p>
          <h1 className="mt-4 text-5xl sm:text-7xl">Every feature is free.</h1>
          <p className="mt-5 text-lg text-muted-foreground">From your first invitation to the final seating plan, use everything in Nupitals for $0. No guest limit, subscription or credit card.</p>
          <Button asChild size="lg" className="mt-7">
            <Link to="/auth" search={{ mode: "signup" }}>Create your free website</Link>
          </Button>
        </header>
        <section className="mt-14 grid gap-x-12 gap-y-9 sm:grid-cols-2" aria-label="Free planning tools">
          {features.map(({ title, body, icon: Icon }) => (
            <article key={title} className="border-t pt-6">
              <Icon aria-hidden="true" className="mb-4 size-6 text-primary" />
              <h2 className="text-3xl">{title}</h2>
              <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
            </article>
          ))}
        </section>
        <section className="mt-12 rounded-lg border bg-card p-7">
          <h2 className="text-3xl">Comparing Nupitals with Joy?</h2>
          <p className="mt-3 leading-relaxed text-muted-foreground">Both offer free wedding websites and RSVPs. <a className="underline underline-offset-4" href="https://withjoy.com/wedding-website/" rel="noreferrer" target="_blank">Joy also offers paid invitation designs</a>. At Nupitals, every design includes printable household QR cards, and you can remove our branding for free.</p>
          <Link className="mt-4 inline-block font-medium text-primary underline underline-offset-4" to="/designs">Explore all nine designs</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
