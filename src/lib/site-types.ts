// Shapes shared by the public wedding site, the editor preview and the server code that feeds them.
import { isSafeLink } from "./wedding-rules";
import type { CoverLayout } from "./themes";

export const PAGE_TYPES = ["home", "story", "schedule", "travel", "party", "photos", "faq", "rsvp", "registry", "guestbook", "songs", "contact"] as const;
export type PageType = (typeof PAGE_TYPES)[number];

export function isPageType(value: string): value is PageType {
  return (PAGE_TYPES as readonly string[]).includes(value);
}

export type Hotel = {
  bookingCode: string;
  deadline: string;
  rate: string;
  name: string;
  address: string;
  url: string;
  note: string;
};
export type PartyMember = {
  name: string;
  role: string;
  bio: string;
};
export type Photo = {
  path: string;
  url: string;
  caption: string;
};
export type FaqItem = {
  q: string;
  a: string;
};

export type CoverLayoutChoice = CoverLayout | "theme";

export interface PageContent {
  spanish: boolean;
  spanishTitle: string;
  translations: {original:string;translation:string}[];
  welcome: string;
  body: string;
  note: string;
  intro: string;
  coverLayout: CoverLayoutChoice;
  showCountdown: boolean;
  showBranding: boolean;
  registries: { name: string; url: string; note: string }[];
  hotels: Hotel[];
  activities: { name: string; url: string; note: string }[];
  milestones: { date: string; title: string; body: string }[];
  streamUrl: string;
  members: PartyMember[];
  photos: Photo[];
  items: FaqItem[];
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}
function list(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => typeof v === "object" && v !== null) : [];
}

/** Page content is stored as loose JSON; this gives every field a safe default. */
export function parseContent(raw: unknown): PageContent {
  const c = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    spanish: c["spanish"]===true,
    spanishTitle: str(c["spanishTitle"]),
    translations: list(c["translations"]).map(t=>({original:str(t["original"]),translation:str(t["translation"])})),
    welcome: str(c["welcome"]),
    body: str(c["body"]),
    note: str(c["note"]),
    intro: str(c["intro"]),
    coverLayout: c["coverLayout"] === "overlay" || c["coverLayout"] === "split" || c["coverLayout"] === "stacked" ? c["coverLayout"] : "theme",
    showCountdown: c["showCountdown"] !== false,
    showBranding: c["showBranding"] === true,
    registries: list(c["registries"]).map((r) => ({ name: str(r["name"]), url: str(r["url"]).trim(), note: str(r["note"]) })),
    streamUrl: str(c["streamUrl"]),
    activities: list(c["activities"]).map((a) => ({ name: str(a["name"]), url: str(a["url"]), note: str(a["note"]) })),
    milestones: list(c["milestones"]).map((m) => ({ date: str(m["date"]), title: str(m["title"]), body: str(m["body"]) })),
    hotels: list(c["hotels"]).map((h) => ({ bookingCode: str(h["bookingCode"]), deadline: str(h["deadline"]), rate: str(h["rate"]), name: str(h["name"]), address: str(h["address"]), url: str(h["url"]), note: str(h["note"]) })),
    members: list(c["members"]).map((m) => ({ name: str(m["name"]), role: str(m["role"]), bio: str(m["bio"]) })),
    photos: list(c["photos"]).map((p) => ({ path: str(p["path"]), url: str(p["url"]), caption: str(p["caption"]) })),
    items: list(c["items"]).map((i) => ({ q: str(i["q"]), a: str(i["a"]) })),
  };
}

/** What gets saved: photo URLs are temporary, so only the stored path is kept. */
export function contentForSave(content: PageContent) {
  return {
    ...content,
    registries: content.registries.map((entry) => ({ ...entry, url: entry.url.trim() })),
    photos: content.photos.map((p) => ({ path: p.path, caption: p.caption })),
  };
}

export interface SiteEvent {
  id: string;
  name: string;
  startsAt: string | null;
  venue: string;
  address: string;
  description: string;
}

/** One registry entry as guests see it; never includes who is giving what. */
export interface RegistryEntry {
  id: string;
  kind: "gift" | "fund";
  title: string;
  description: string;
  url: string;
  photoUrl: string | null;
  priceCents: number | null;
  quantity: number;
  claimed: number;
  raisedCents: number;
}

/** An approved guest contribution as other guests see it. */
export interface GuestPost {
  id: string;
  name: string;
  body: string;
  artist: string;
  photoUrl: string | null;
  createdAt: string;
}

export interface SitePage {
  type: PageType;
  title: string;
  content: PageContent;
}

export interface SiteData {
  viewKey?: string;
  slug: string;
  partnerOne: string;
  partnerTwo: string;
  weddingDate: string | null;
  location: string;
  theme: string;
  accent: string;
  fontPair: string;
  heroImageUrl: string | null;
  coverLayout: CoverLayout | null;
  showCountdown: boolean;
  showBranding: boolean;
  rsvpDeadline: string | null;
  pages: SitePage[];
  events: SiteEvent[];
  registry: { currency: string; items: RegistryEntry[] };
  guestPosts: { notes: GuestPost[]; songs: GuestPost[]; photos: GuestPost[]; photosOpen: boolean };
}

export interface RsvpParty {
  token: string;
  householdName: string;
  note: string;
  open: boolean;
  deadline: string | null;
  guests: { id: string; firstName: string; lastName: string; isPlusOne: boolean; isChild: boolean; dietary: string }[];
  events: (SiteEvent & { mealOptions: string[]; guestIds: string[] })[];
  responses: { eventId: string; guestId: string; response: "attending" | "declined"; mealChoice: string | null }[];
  questions: { id: string; audience: string; prompt: string; answer: string }[];
}

// Event times are wall-clock times at the venue, stored as if UTC and always shown in UTC.
export function formatEventTime(iso: string | null, locale="en-US"): string {
  if (!iso) return locale==="es"?"Hora por confirmar":"Time to be announced";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return locale==="es"?"Hora por confirmar":"Time to be announced";
  return new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(d);
}

export function formatWeddingDate(date: string | null, locale="en-US"): string {
  if (!date) return locale==="es"?"Fecha por confirmar":"Date to be announced";
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return locale==="es"?"Fecha por confirmar":"Date to be announced";
  return new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(d);
}

export function toLocalInput(iso: string | null): string {
  return iso ? iso.slice(0, 16) : "";
}
export function fromLocalInput(value: string): string | null {
  return value ? `${value}:00Z` : null;
}

export function validRegistry(entry: PageContent["registries"][number]) {
  return !!entry.name.trim() && isSafeLink(entry.url.trim());
}

/** Only authored text can be translated. URLs, codes, money and photo paths stay canonical. */
export function pagePhrases(c: PageContent, page: PageType, events: { name: string; description: string }[], items: { title: string; description: string }[]) {
  return [
    ...new Set(
      [
        ...(page === "schedule" ? events.flatMap((e) => [e.name, e.description]) : []),
        ...(page === "registry" ? items.flatMap((item) => [item.title, item.description]) : []),
        c.welcome,
        c.intro,
        c.body,
        c.note,
        ...c.items.flatMap((i) => [i.q, i.a]),
        ...c.milestones.flatMap((m) => [m.date, m.title, m.body]),
        ...c.hotels.flatMap((h) => [h.deadline, h.note, h.rate]),
        ...c.members.flatMap((m) => [m.role, m.bio]),
        ...c.photos.map((p) => p.caption),
        ...c.registries.map((r) => r.note),
        ...c.activities.flatMap((a) => [a.name, a.note]),
      ].filter(Boolean),
    ),
  ];
}


/** Remove obsolete translations, especially after a previously public event becomes private. */
export function currentTranslations(...args: Parameters<typeof pagePhrases>) {
  const phrases = new Set(pagePhrases(...args));
  return args[0].translations.filter((t) => t.translation.trim() && phrases.has(t.original));
}
