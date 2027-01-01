import type { PublicSiteResult } from "./public-site.server";
import type { PageType } from "./site-types";

/** Child wedding pages keep the couple's names in their title and inherit privacy from their parent. */
export function weddingPageHead(value: unknown, page: PageType) {
  const result = value as PublicSiteResult | undefined;
  if (!result || result.status === "not_found") return { meta: [{ title: "Wedding website" }, { name: "robots", content: "noindex" }] };
  const site = result.status === "ok" ? result.site : null;
  const names = site ? `${site.partnerOne} & ${site.partnerTwo}` : result.status === "locked" ? `${result.partnerOne} & ${result.partnerTwo}` : "Our wedding";
  const pageName = site?.pages.find((p) => p.type === page)?.title ?? (page === "home" ? "Our wedding" : "Wedding details");
  const title = page === "home" ? `${names} — Our wedding` : `${pageName} — ${names}`;
  const description = `The wedding of ${names}. Find the schedule, travel details and RSVP here.`;
  const privateSite = page === "contact" || result.status !== "ok" || result.hidden;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      ...(privateSite ? [{ name: "robots", content: "noindex" }] : []),
    ],
  };
}
