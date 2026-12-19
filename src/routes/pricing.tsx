import { Link, createFileRoute } from "@tanstack/react-router";
import { Check } from "lucide-react";

import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { PREMIUM_PRICE } from "@/lib/billing-rules";
import { FREE_FEATURES, PREMIUM_FEATURES } from "@/lib/plans";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Nupitals" },
      { name: "description", content: "Nupitals's wedding website and RSVPs are free with no guest limit. Premium adds extra designs, a seating chart and a site without our name for $9 a month." },
      { property: "og:title", content: "Pricing — Nupitals" },
      { property: "og:description", content: "Free wedding website and RSVPs with no guest limit. Premium is $9 a month." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Pricing,
});

const QUESTIONS = [
  { q: "Is the RSVP really free?", a: "Yes. There is no guest limit and nothing about collecting replies is held back: every event, meal choices, dietary needs, your own questions and the export are all included." },
  { q: "What happens to my site if I stop Premium?", a: "Nothing is deleted. Your site switches to a free design, the Nupitals line returns, and your seating chart stays saved but can't be changed until you upgrade again." },
  { q: "Can I try a Premium design first?", a: "Yes. You can preview every Premium design with your own content in the website editor before upgrading." },
];

function Pricing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 py-12 md:py-16">
        <h1 className="max-w-2xl text-5xl sm:text-6xl">Free where it matters</h1>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">Your website, guest list and RSVPs cost nothing. Premium is there if you want a little more polish.</p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <section className="rounded-lg border bg-card p-6 md:p-8" aria-labelledby="plan-free">
            <h2 id="plan-free" className="text-3xl">Free</h2>
            <p className="mt-2 font-display text-5xl">$0</p>
            <p className="text-sm text-muted-foreground">For as long as you need it</p>
            <ul className="mt-6 space-y-3 text-sm">
              {FREE_FEATURES.map((f) => (
                <li key={f} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                  <Check className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Button asChild size="lg" className="mt-8 w-full">
              <Link to="/auth" search={{ mode: "signup" }}>
                Start free
              </Link>
            </Button>
          </section>

          <section className="rounded-lg border-2 border-primary bg-card p-6 md:p-8" aria-labelledby="plan-premium">
            <h2 id="plan-premium" className="text-3xl">Premium</h2>
            <p className="mt-2 font-display text-5xl">
              {PREMIUM_PRICE.label} <span className="font-sans text-base text-muted-foreground">per {PREMIUM_PRICE.period}</span>
            </p>
            <p className="text-sm text-muted-foreground">Everything in Free, plus:</p>
            <ul className="mt-6 space-y-4 text-sm">
              {PREMIUM_FEATURES.map((f) => (
                <li key={f.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                  <Check className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                  <span>
                    <span className="block font-medium">{f.title}</span>
                    <span className="block text-muted-foreground">{f.body}</span>
                  </span>
                </li>
              ))}
            </ul>
            <Button asChild size="lg" variant="outline" className="mt-8 w-full">
              <Link to="/auth" search={{ mode: "signup" }}>
                Start free, upgrade later
              </Link>
            </Button>
          </section>
        </div>

        <section className="mt-16 max-w-2xl">
          <h2 className="text-4xl">Questions</h2>
          <dl className="mt-4 divide-y">
            {QUESTIONS.map((item) => (
              <div key={item.q} className="py-5">
                <dt className="text-xl font-medium">{item.q}</dt>
                <dd className="mt-2 text-muted-foreground">{item.a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
