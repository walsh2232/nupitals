import { Link, createFileRoute } from "@tanstack/react-router";

import { ContactForm } from "@/components/site/ContactForm";
import { GuestPostForm } from "@/components/site/GuestPosts";
import { GiftClaim } from "@/components/site/GiftClaim";
import { RsvpForm } from "@/components/site/RsvpForm";
import { usePublicSite } from "@/components/site/site-context";
import { SitePageView, type RenderLink } from "@/components/site/WeddingSite";
import { isPageType } from "@/lib/site-types";

import { weddingPageHead } from "@/lib/wedding-head";

export const Route = createFileRoute("/w/$slug/$page")({
  // t is a guest's personal RSVP link token.
  validateSearch: (s: Record<string, unknown>): { t?: string } => {
    const t = s["t"];
    return typeof t === "string" && /^[0-9a-f-]{36}$/i.test(t) ? { t } : {};
  },
  head: ({ matches, params }) => weddingPageHead(matches.find((m) => String(m.routeId) === "/w/$slug")?.loaderData, isPageType(params.page) ? params.page : "home"),
  component: WeddingPage,
});

function WeddingPage() {
  const { site } = usePublicSite();
  const { slug, page } = Route.useParams();
  const { t } = Route.useSearch();
  const renderLink: RenderLink = (type, label, className) => (
    <Link key={type} to="/w/$slug/$page" params={{ slug, page: type }} className={className}>
      {label}
    </Link>
  );
  if (!isPageType(page) || page === "home" || !site.pages.some((p) => p.type === page)) {
    return (
      <div className="px-6 py-24 text-center">
        <h1 className="font-w-display text-4xl">This page isn't available</h1>
        <Link to="/w/$slug" params={{ slug }} className="mt-4 inline-block text-w-accent underline underline-offset-4">
          Back to the wedding site
        </Link>
      </div>
    );
  }
  const rsvpProps = { slug, ...(t ? { token: t } : {}) };
  return <SitePageView contact={<ContactForm key={slug}/>} site={site} page={page} renderLink={renderLink} rsvp={page === "rsvp" ? <RsvpForm key={JSON.stringify([slug, t])} {...rsvpProps} /> : null} gift={(item) => <GiftClaim key={item.id} slug={slug} item={item} currency={site.registry.currency} />} post={(kind) => <GuestPostForm key={kind} slug={slug} kind={kind} />} />;
}
