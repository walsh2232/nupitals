import { Link, createFileRoute } from "@tanstack/react-router";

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

export const Route = createFileRoute("/designs")({
  head: () => ({
    meta: [
      { title: "Wedding website designs — Nupitals" },
      { name: "description", content: "Browse Nupitals's wedding website designs, from garden romantic to black tie. Change colors and fonts, and switch any time." },
      { property: "og:title", content: "Wedding website designs — Nupitals" },
      { property: "og:description", content: "Browse Nupitals's wedding website designs. Change colors and fonts, and switch any time." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Designs,
});

function Designs() {
  const images = [heroImage, coastImage, tableImage];
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-12 md:py-16">
        <h1 className="text-5xl sm:text-6xl">Wedding website designs</h1>
        <p className="mt-4 max-w-xl text-lg text-muted-foreground">Every design works with your own photos, colors and fonts. Switch whenever you like; your content stays exactly as it is.</p>
        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {THEMES.map((t, i) => (
            <article key={t.id}>
              <ThemePreview theme={t} image={images[i % images.length] ?? heroImage} />
              <h2 className="mt-3 text-2xl">{t.name}{t.premium ? <span className="ml-2 rounded-full bg-secondary px-2 py-0.5 align-middle font-sans text-xs tracking-wide uppercase text-muted-foreground">Premium</span> : null}</h2>
              <p className="text-sm text-muted-foreground">{t.description}</p>
            </article>
          ))}
        </div>
        <div className="mt-14 text-center">
          <Button asChild size="lg">
            <Link to="/auth" search={{ mode: "signup" }}>
              Start with any design
            </Link>
          </Button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
