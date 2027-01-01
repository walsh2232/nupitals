import { Link, createFileRoute } from "@tanstack/react-router";
import { CalendarHeart, Camera, Gift, Globe, ListChecks, Lock, Mail, MapPin, Users } from "lucide-react";

import heroImageAsset from "@/assets/hero-couple.asset.json";
import coastImageAsset from "@/assets/couple-coast.asset.json";
import tableImageAsset from "@/assets/reception-table.asset.json";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { ThemePreview } from "@/components/ThemePreview";
import { Button } from "@/components/ui/button";
import { THEMES } from "@/lib/themes";

const heroImage = heroImageAsset.url;

const tableImage = tableImageAsset.url;

const coastImage = coastImageAsset.url;

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Nupitals — Wedding websites, guest lists and RSVPs" },
      { name: "description", content: "Create a beautiful wedding website in minutes. Manage your guest list, collect RSVPs and share save the dates and invitations, free." },
      { property: "og:title", content: "Nupitals — Wedding websites, guest lists and RSVPs" },
      { property: "og:description", content: "Create a beautiful wedding website in minutes. Manage your guest list, collect RSVPs and share invitations." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: Globe, title: "A wedding website that feels like you", body: "Your story, schedule, travel tips, wedding party, photos and FAQ. Pick a design, change colors and fonts, and switch any time without losing a word." },
  { icon: Users, title: "A guest list that stays organised", body: "Group families into households, add plus-ones and children, label sides and circles, or import the spreadsheet you already have." },
  { icon: CalendarHeart, title: "RSVPs without the chasing", body: "Guests open a personal invitation link and reply for their household: every event, meal choices, dietary needs and your own questions." },
  { icon: Mail, title: "Save the dates and invitations", body: "Share a personal link or print a matching QR card. Each household sees just the events they’re invited to." },
  { icon: ListChecks, title: "A plan for the big day", body: "Start a checklist from your wedding date. Track vendor quotes, deposits and balances, then share a day-of timeline with your team." },
  { icon: Gift, title: "Gifts and honeymoon funds", body: "Add gifts from any shop or link a fund. Guests can reserve a gift, and you can keep track of deliveries and write personal thank-you notes." },
  { icon: Camera, title: "Photographs, notes and songs", body: "Print a QR card for the tables. Review guest photos and guestbook entries before they appear, and export requests for your DJ." },
  { icon: MapPin, title: "Help guests make the trip", body: "Share hotel codes and booking deadlines, recommend your favourite local places and offer your site in English and Spanish." },
  { icon: Lock, title: "Private when you want it", body: "Keep your site public, protect it with a guest password, or hide it from search engines." },
];

const STEPS = [
  { n: "1", title: "Sign up", body: "With your email. Tell us your names and date." },
  { n: "2", title: "Make it yours", body: "Your starter site is ready straight away. Add your details and pick a design." },
  { n: "3", title: "Invite your guests", body: "Share a personal link with each household and watch the replies come in." },
];

function Index() {
  const sample = [THEMES[0]!, THEMES[1]!, THEMES[2]!];
  const images = [heroImage, coastImage, tableImage];
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 md:grid-cols-2 md:py-20">
          <div>
            <p className="text-xs font-medium tracking-[0.3em] uppercase text-blush">Wedding websites &amp; RSVPs</p>
            <h1 className="mt-4 text-5xl leading-[1.02] sm:text-6xl lg:text-7xl">
              Everything for your wedding, <em className="text-blush">in one place</em>
            </h1>
            <p className="mt-6 max-w-md text-lg text-muted-foreground">Create your wedding website, invite every guest and plan every table. All nine designs and every planning tool are free.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/auth" search={{ mode: "signup" }}>
                  Start your website
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link to="/designs">See the designs</Link>
              </Button>
            </div>
          </div>
          <div className="relative">
            <img src={heroImage} alt="A couple celebrating their wedding" fetchPriority="high" width={1536} height={1024} className="aspect-[4/5] w-full rounded-t-full object-cover shadow-soft md:aspect-[3/4]" />
            <div className="absolute -bottom-5 left-4 rounded-md border bg-card px-5 py-4 shadow-soft sm:left-8">
              <p className="text-xs tracking-[0.2em] uppercase text-muted-foreground">Replies so far</p>
              <p className="mt-1 font-display text-3xl">
                86 <span className="text-base text-muted-foreground">attending</span>
              </p>
            </div>
          </div>
        </section>

        <section className="bg-secondary/60 py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="max-w-xl text-4xl sm:text-5xl">From "save the date" to the last dance</h2>
            <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title}>
                  <f.icon className="size-6 text-blush" aria-hidden="true" />
                  <h3 className="mt-3 text-2xl">{f.title}</h3>
                  <p className="mt-2 text-muted-foreground">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-16 md:py-24">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            <h2 className="text-4xl sm:text-5xl">Designs for every celebration</h2>
            <Link to="/designs" className="text-sm font-medium text-primary underline underline-offset-4">
              All designs
            </Link>
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {sample.map((t, i) => (
              <div key={t.id}>
                <ThemePreview theme={t} image={images[i] ?? heroImage} />
                <p className="mt-3 font-display text-2xl">{t.name}</p>
                <p className="text-sm text-muted-foreground">{t.description}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-16 md:pb-24">
          <div className="grid items-center gap-6 rounded-lg border bg-card p-6 md:grid-cols-[minmax(0,1fr)_auto] md:p-10">
            <div>
              <h2 className="text-4xl sm:text-5xl">Every feature is free.</h2>
              <p className="mt-3 max-w-2xl text-muted-foreground">Invite as many guests as you like. Keep private events off the public schedule, collect dietary needs and seat households together. You can even remove our name from your site. No subscription or credit card required.</p>
            </div>
            <Button asChild variant="outline" size="lg">
              <Link to="/pricing">See what’s included</Link>
            </Button>
          </div>
        </section>

        <section className="border-y bg-card py-16 md:py-24">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-center text-4xl sm:text-5xl">Ready in three steps</h2>
            <ol className="mt-10 grid gap-8 md:grid-cols-3">
              {STEPS.map((s) => (
                <li key={s.n} className="text-center">
                  <span className="font-display text-6xl text-blush">{s.n}</span>
                  <h3 className="mt-2 text-2xl">{s.title}</h3>
                  <p className="mt-2 text-muted-foreground">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="relative isolate overflow-hidden px-4 py-20 text-center md:py-28">
          <img src={tableImage} alt="" loading="lazy" width={1536} height={1024} className="absolute inset-0 -z-20 size-full object-cover" />
          <div className="absolute inset-0 -z-10 bg-primary/75" />
          <h2 className="mx-auto max-w-2xl text-4xl text-primary-foreground sm:text-6xl">Your guests are waiting for the details</h2>
          <Button asChild size="lg" variant="secondary" className="mt-8">
            <Link to="/auth" search={{ mode: "signup" }}>
              Create your wedding website
            </Link>
          </Button>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
