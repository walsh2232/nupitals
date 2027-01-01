import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SiteFrame, SitePageView, type RenderLink } from "@/components/site/WeddingSite";
import { contentForSave, currentTranslations, PAGE_TYPES, parseContent, validRegistry, type SiteData } from "@/lib/site-types";
import { Route as WeddingRoute } from "@/routes/w.$slug";

vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/public-site.functions", () => ({ getPublicSite: vi.fn() }));

const site: SiteData = {
  slug: "schedule",
  partnerOne: "Emma",
  partnerTwo: "Noah",
  weddingDate: null,
  location: "",
  theme: "garden",
  accent: "",
  fontPair: "",
  heroImageUrl: null,
  coverLayout: null,
  showCountdown: false,
  showBranding: false,
  rsvpDeadline: null,
  pages: PAGE_TYPES.map((type) => ({ type, title: type.toUpperCase(), content: parseContent({}) })),
  events: [],
  registry: { currency: "USD", items: [] },
  guestPosts: { notes: [], songs: [], photos: [], photosOpen: false },
};

async function showWedding(path: string) {
  const root = createRootRoute();
  const component = WeddingRoute.options.component;
  if (!component) throw new Error("Missing wedding layout");
  const layout = createRoute({
    getParentRoute: () => root,
    path: "/w/$slug",
    component,
    loader: () => ({ status: "ok", site, hidden: false } as const),
  });
  const home = createRoute({ getParentRoute: () => layout, path: "/", component: () => <h1>Wedding home</h1> });
  const page = createRoute({ getParentRoute: () => layout, path: "$page", component: () => <h1>Wedding details</h1> });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([home, page])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return within(await screen.findByRole("navigation", { name: "Wedding site" }));
}

describe("wedding navigation", () => {
  it("marks Home, not Schedule, when the wedding address happens to be schedule", async () => {
    const nav = await showWedding("/w/schedule");
    expect(nav.getByRole("link", { name: "HOME", current: "page" })).toHaveClass("bg-w-accent");
    expect(nav.getByRole("link", { name: "SCHEDULE" })).not.toHaveClass("bg-w-accent");
  });

  it("has just one current nav link on an RSVP URL with a personal token", async () => {
    const nav = await showWedding("/w/schedule/rsvp?t=11111111-1111-4111-8111-111111111111");
    expect(nav.getAllByRole("link", { current: "page" })).toEqual([nav.getByRole("link", { name: "RSVP" })]);
    expect(nav.getByRole("link", { name: "HOME" })).toHaveAttribute("href", "/w/schedule");
  });

  it("passes the active page to preview buttons and retains every visible page in the nav", () => {
    const renderLink: RenderLink = (type, label, className, current) => (
      <button type="button" aria-current={current ? "page" : undefined} className={className}>{label}</button>
    );
    const { rerender } = render(<SiteFrame site={site} current="travel" renderLink={renderLink}>Preview</SiteFrame>);
    const nav = within(screen.getByRole("navigation", { name: "Wedding site" }));
    expect(nav.getAllByRole("listitem")).toHaveLength(PAGE_TYPES.filter(type=>type!=="contact").length);
    expect(nav.getByRole("button", { name: "TRAVEL", current: "page" })).toBeVisible();
    rerender(<SiteFrame site={site} current="rsvp" renderLink={renderLink}>Preview</SiteFrame>);
    expect(nav.getAllByRole("button", { current: "page" })).toEqual([nav.getByRole("button", { name: "RSVP" })]);
  });
});


it("uses Spanish navigation and authored travel copy with original text fallback", () => {
  const bilingual = {...site, pages:site.pages.map(p=>({...p,content:parseContent({
    spanish:p.type==="home",body:"Ferry",translations:[{original:"Ferry",translation:"Transbordador"}],
    hotels:[{name:"Bay Hotel",bookingCode:"SUMMER",rate:"$100"}],
    activities:[{name:"Park",url:"https:/bad.example"}],
  })}))};
  const renderLink:RenderLink=(_,label)=><span>{label}</span>;
  render(<SiteFrame current="travel" site={bilingual} renderLink={renderLink}>
    <SitePageView site={bilingual} page="travel" renderLink={renderLink} rsvp={null}/>
  </SiteFrame>);
  expect(screen.getByText("Ferry")).toBeVisible();
  fireEvent.change(screen.getByRole("combobox"),{target:{value:"es"}});
  expect(screen.getByText("Transbordador")).toBeVisible();
  expect(screen.getByText("Inicio")).toBeVisible();
  expect(screen.getByText("SUMMER")).toBeVisible();
  expect(screen.getByText("Park").closest("a")).toBeNull();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "en" } });
  expect(screen.getByText("Ferry")).toBeVisible();
  expect(screen.queryByText("Transbordador")).toBeNull();
});

it("drops obsolete and private translations before rendering the guest site", () => {
  const content = parseContent({
    translations: [
      { original: "Dinner", translation: "Cena" },
      { original: "Private rehearsal", translation: "Ensayo privado" },
      { original: "Plates", translation: "Platos" },
      { original: "On the terrace", translation: " " },
    ],
  });
  const events = [{ name: "Dinner", description: "On the terrace" }];
  const items = [{ title: "Plates", description: "" }];
  expect(currentTranslations(content, "schedule", events, items)).toEqual([content.translations[0]]);
  expect(currentTranslations(content, "registry", events, items)).toEqual([content.translations[2]]);
  expect(currentTranslations(content, "schedule", [], items)).toEqual([]);
});

it("normalizes whitespace around existing and newly pasted registry URLs", () => {
  const url = " https://registry.example/couple  ";
  const legacy = parseContent({ registries: [{ name: "Registry", url }] });
  expect(legacy.registries[0]?.url).toBe(url.trim());
  const draft = { ...legacy, registries: [{ name: "Registry", note: "", url }] };
  expect(validRegistry(draft.registries[0]!)).toBe(true);
  expect(contentForSave(draft).registries[0]?.url).toBe(url.trim());
  expect(validRegistry({ name: "Invalid", note: "", url: " https:/registry.example " })).toBe(false);
});

it("renders a registry pasted with a nonbreaking space before saving", () => {
  const draft = {
    ...site,
    pages: site.pages.map((page) => page.type === "home" ? {
      ...page,
      content: {
        ...page.content,
        registries: [{ name: "Registry", note: "", url: "\u00a0https://registry.example/couple " }],
      },
    } : page),
  };
  const renderLink: RenderLink = (_, label) => <span>{label}</span>;
  render(<SitePageView site={draft} page="home" renderLink={renderLink} rsvp={null} />);
  expect(screen.getByText("registry.example")).toBeVisible();
  expect(screen.getByRole("link", { name: "Registry" })).toHaveAttribute("href", "https://registry.example/couple");
});
