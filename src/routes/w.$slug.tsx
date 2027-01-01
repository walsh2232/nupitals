import { Link, Outlet, createFileRoute, notFound, useMatches, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";

import { SiteContext } from "@/components/site/site-context";
import { SiteFrame, type RenderLink } from "@/components/site/WeddingSite";
import { getPublicSite, recordVisit } from "@/lib/public-site.functions";
import { isPageType, type PageType, type SiteData } from "@/lib/site-types";
import { themeStyle } from "@/lib/themes";

export const Route = createFileRoute("/w/$slug")({
  loader: async ({ params }) => {
    const result = await getPublicSite({ data: { slug: params.slug } });
    if (result.status === "not_found") throw notFound();
    return result;
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Wedding website" }, { name: "robots", content: "noindex" }] };
    const names = loaderData.status === "ok" ? `${loaderData.site.partnerOne} & ${loaderData.site.partnerTwo}` : `${loaderData.partnerOne} & ${loaderData.partnerTwo}`;
    const title = `${names} — Our wedding`;
    const description = `Join ${names} for their wedding. Find the schedule, travel details and RSVP here.`;
    const noindex = loaderData.status !== "ok" || loaderData.hidden;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary" },
        ...(noindex ? [{ name: "robots", content: "noindex" }] : []),
      ],
    };
  },
  component: WeddingLayout,
  notFoundComponent: () => (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-4xl">We couldn't find this wedding</h1>
      <p className="mt-3 text-muted-foreground">Check the web address on your invitation, or ask the couple whether their site is published yet.</p>
      <Link to="/" className="mt-6 text-primary underline underline-offset-4">
        Go to Nupitals
      </Link>
    </div>
  ),
  errorComponent: WeddingError,
});

function WeddingError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <h1 className="text-4xl">This page didn't load</h1>
      <button type="button" className="mt-6 text-primary underline underline-offset-4" onClick={() => { void router.invalidate(); reset(); }}>
        Try again
      </button>
    </div>
  );
}

function WeddingLayout() {
  const initial = Route.useLoaderData();
  const { slug } = Route.useParams();
  const router = useRouter();
  const unlock = useServerFn(getPublicSite);
  const [unlocked, setUnlocked] = useState<{ slug: string; site: SiteData; password: string } | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const current = useMatches({
    select: (matches): PageType | null => {
      const leaf = matches.at(-1);
      if (leaf?.routeId === "/w/$slug/") return "home";
      if (leaf?.routeId !== "/w/$slug/$page") return null;
      const { page } = leaf.params as { page?: string };
      return page && page !== "home" && isPageType(page) ? page : null;
    },
  });

  async function tryPassword(value: string, silent: boolean) {
    setBusy(true);
    try {
      const res = await unlock({ data: { slug, password: value } });
      if (res.status === "ok") {
        setUnlocked({ slug, site: res.site, password: value });
        window.sessionStorage.setItem(`guest-password:${slug}`, value);
      } else if (!silent) setError("That password isn't right. Check your invitation and try again.");
    } catch {
      if (!silent) setError("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  // A guest who already entered the password in this tab isn't asked again.
  useEffect(() => {
    if (initial.status !== "locked") return;
    const saved = window.sessionStorage.getItem(`guest-password:${slug}`);
    if (saved) void tryPassword(saved, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, initial.status]);

  const currentUnlock = unlocked?.slug === slug ? unlocked : null;
  const site = initial.status === "ok" ? initial.site : currentUnlock?.site;

  const viewKey = site?.viewKey;
  const lastVisit = useRef<string | null>(null);
  useEffect(() => {
    if (!viewKey || !current) {
      lastVisit.current = null;
      return;
    }
    const visit = [slug, current, viewKey].join("/");
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    void recordVisit({ data: { slug, page: current, viewKey } }).catch(() => undefined);
  }, [slug, current, viewKey]);

  if (!site) {
    if (initial.status !== "locked") return null;
    const onSubmit = (e: FormEvent) => {
      e.preventDefault();
      setError(null);
      void tryPassword(password, false);
    };
    return (
      <div style={themeStyle(initial.theme, initial.accent, initial.fontPair) as CSSProperties} className="flex min-h-screen flex-col items-center justify-center bg-w-bg px-4 font-w-body text-w-fg">
        <h1 className="text-center font-w-display text-5xl">
          {initial.partnerOne} &amp; {initial.partnerTwo}
        </h1>
        <p className="mt-4 text-center text-w-muted">This wedding site is private. Enter the password from your invitation.</p>
        <form onSubmit={onSubmit} className="mt-8 w-full max-w-xs space-y-3">
          <label htmlFor="guest-password" className="sr-only">
            Guest password
          </label>
          <input
            id="guest-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Guest password"
            className="w-full rounded-sm border border-w-border bg-w-card px-3 py-2.5 outline-hidden focus-visible:ring-2 focus-visible:ring-w-accent"
          />
          {error ? (
            <p className="text-sm text-w-accent" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" disabled={busy} className="w-full rounded-full bg-w-accent px-8 py-3 text-sm tracking-[0.2em] uppercase text-w-accent-fg disabled:opacity-50">
            {busy ? "Checking…" : "Enter"}
          </button>
        </form>
      </div>
    );
  }

  const renderLink: RenderLink = (type, label, className) =>
    type === "home" ? (
      <Link key={type} to="/w/$slug" params={{ slug }} activeOptions={{ exact: true, includeSearch: false }} className={className}>
        {label}
      </Link>
    ) : (
      <Link key={type} to="/w/$slug/$page" params={{ slug, page: type }} activeOptions={{ exact: true, includeSearch: false }} className={className}>
        {label}
      </Link>
    );

  return (
    <SiteContext.Provider value={currentUnlock ? { site, password: currentUnlock.password, refresh: () => tryPassword(currentUnlock.password, true) } : { site, refresh: () => router.invalidate() }}>
      <SiteFrame site={site} current={current} renderLink={renderLink} className="min-h-screen">
        <Outlet />
      </SiteFrame>
    </SiteContext.Provider>
  );
}
