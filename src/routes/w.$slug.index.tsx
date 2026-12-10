import { Link, createFileRoute } from "@tanstack/react-router";

import { usePublicSite } from "@/components/site/site-context";
import { SitePageView, type RenderLink } from "@/components/site/WeddingSite";

import { weddingPageHead } from "@/lib/wedding-head";

export const Route = createFileRoute("/w/$slug/")({
  head: ({ matches }) => weddingPageHead(matches.find((m) => String(m.routeId) === "/w/$slug")?.loaderData, "home"),
  component: WeddingHome,
});

function WeddingHome() {
  const { site } = usePublicSite();
  const { slug } = Route.useParams();
  const renderLink: RenderLink = (type, label, className) => (
    <Link key={type} to="/w/$slug/$page" params={{ slug, page: type }} className={className}>
      {label}
    </Link>
  );
  return <SitePageView site={site} page="home" renderLink={renderLink} rsvp={null} />;
}
