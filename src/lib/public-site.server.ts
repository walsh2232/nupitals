// Server-only: everything signed-out guests can reach. Uses the admin client, so every
// function here checks publication, the guest password and household ownership itself.
import { supabaseAdmin } from "@/integrations/supabase/admin.server";
import { currentTranslations, isPageType, parseContent, type RsvpParty, type SiteData } from "./site-types";
import { getTheme } from "./themes";
import { showRsvpQuestion, hasCompleteRsvp, isWeddingPhotoPath, isInvited, isRsvpOpen, isSafeLink, registryProgress, todayIso } from "./wedding-rules";

const BUCKET = "wedding-photos";

function hex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const PASSWORD_ITERATIONS = 600_000;

async function deriveGuestPassword(weddingId: string, password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`${weddingId}:${password.trim()}`), "PBKDF2", false, ["deriveBits"]);
  const digest = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256);
  return hex(new Uint8Array(digest));
}

export async function hashGuestPassword(weddingId: string, password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2-sha256$${hex(salt)}$${await deriveGuestPassword(weddingId, password, salt)}`;
}

async function legacyGuestPassword(weddingId: string, password: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${weddingId}:${password.trim()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return hex(new Uint8Array(digest));
}

async function signPaths(weddingId: string, paths: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(paths.filter((path) => isWeddingPhotoPath(weddingId, path)))];
  if (unique.length === 0) return out;
  const { data } = await supabaseAdmin.storage.from(BUCKET).createSignedUrls(unique, 60 * 60 * 12);
  for (const row of data ?? []) {
    if (row.path && row.signedUrl) out.set(row.path, row.signedUrl);
  }
  return out;
}

async function getPublishedWedding(slug: string) {
  const { data, error } = await supabaseAdmin.from("weddings").select("*").eq("slug", slug).eq("published", true).maybeSingle();
  if (error) throw new Error("Unable to load the wedding site.");
  return data;
}

async function passwordOk(wedding: { id: string; privacy: string; guest_password_hash: string | null }, password: string | undefined) {
  if (wedding.privacy !== "password") return true;
  if (!password || !wedding.guest_password_hash) return false;
  const stored = wedding.guest_password_hash;
  const modern = /^pbkdf2-sha256\$([0-9a-f]{32})\$([0-9a-f]{64})$/.exec(stored);
  if (modern?.[1] && modern[2]) {
    const salt = Uint8Array.from(modern[1].match(/../g) ?? [], (pair) => parseInt(pair, 16));
    return (await deriveGuestPassword(wedding.id, password, salt)) === modern[2];
  }
  // Existing sites retain access until the couple sets a new password.
  return /^[0-9a-f]{64}$/.test(stored) && (await legacyGuestPassword(wedding.id, password)) === stored;
}

export type PublicSiteResult =
  | { status: "not_found" }
  | { status: "locked"; partnerOne: string; partnerTwo: string; theme: string; accent: string; fontPair: string; wrongPassword: boolean }
  | { status: "ok"; site: SiteData; hidden: boolean };

export async function loadPublicSite(slug: string, password: string | undefined): Promise<PublicSiteResult> {
  const wedding = await getPublishedWedding(slug);
  if (!wedding) return { status: "not_found" };
  const theme = getTheme(wedding.theme).id;
  if (!(await passwordOk(wedding, password))) {
    return {
      status: "locked",
      partnerOne: wedding.partner_one,
      partnerTwo: wedding.partner_two,
      theme,
      accent: wedding.accent,
      fontPair: wedding.font_pair,
      wrongPassword: Boolean(password),
    };
  }
  const [{ data: pages }, { data: events }] = await Promise.all([
    supabaseAdmin.from("site_pages").select("type,title,position,content").eq("wedding_id", wedding.id).eq("visible", true).order("position"),
    supabaseAdmin.from("events").select("id,name,starts_at,venue,address,description,position").eq("wedding_id", wedding.id).eq("invite_all", true).order("position"),
  ]);
  const parsed = (pages ?? []).flatMap((p) => (isPageType(p.type) ? [{ type: p.type, title: p.title, content: parseContent(p.content) }] : []));
  const homeContent = parsed.find((p) => p.type === "home")?.content;
  const paths = parsed.flatMap((p) => p.content.photos.map((ph) => ph.path));
  const registry = parsed.some((p) => p.type === "registry") ? await loadRegistry(wedding.id) : { items: [], gifts: [] };
  for (const item of registry.items) if (item.photo_path) paths.push(item.photo_path);
  const posts = await loadGuestPosts(wedding.id, parsed.map((p) => p.type));
  for (const post of posts) if (post.photo_path) paths.push(post.photo_path);
  if (wedding.hero_image_url) paths.push(wedding.hero_image_url);
  const signed = await signPaths(wedding.id, paths);
  for (const p of parsed) {
    p.content.translations = homeContent?.spanish
      ? currentTranslations(p.content, p.type, events ?? [], registry.items)
      : [];
    p.content.photos = p.content.photos.map((ph) => ({ ...ph, url: signed.get(ph.path) ?? "" })).filter((ph) => ph.url);
  }
  return {
    status: "ok",
    hidden: wedding.privacy !== "public",
    site: {
      slug: wedding.slug,
      viewKey: wedding.view_key,
      partnerOne: wedding.partner_one,
      partnerTwo: wedding.partner_two,
      weddingDate: wedding.wedding_date,
      location: wedding.location,
      theme,
      accent: wedding.accent,
      fontPair: wedding.font_pair,
      heroImageUrl: wedding.hero_image_url ? (signed.get(wedding.hero_image_url) ?? null) : null,
      coverLayout: homeContent && homeContent.coverLayout !== "theme" ? homeContent.coverLayout : null,
      showCountdown: homeContent?.showCountdown ?? true,
      showBranding: homeContent?.showBranding ?? false,
      rsvpDeadline: wedding.rsvp_deadline,
      pages: parsed,
      events: (events ?? []).map((e) => ({ id: e.id, name: e.name, startsAt: e.starts_at, venue: e.venue, address: e.address, description: e.description })),
      guestPosts: {
        notes: posts.filter((p) => p.kind === "note").map((p) => toGuestPost(p, signed)),
        songs: posts.filter((p) => p.kind === "song").map((p) => toGuestPost(p, signed)),
        photos: posts.filter((p) => p.kind === "photo").map((p) => toGuestPost(p, signed)).filter((p) => p.photoUrl),
        photosOpen: wedding.guest_photos_open,
      },
      registry: {
        currency: wedding.currency,
        items: registry.items.map((item) => {
          const progress = registryProgress(item, registry.gifts);
          return {
            id: item.id,
            kind: item.kind === "fund" ? ("fund" as const) : ("gift" as const),
            title: item.title,
            description: item.description,
            url: isSafeLink(item.url) ? item.url : "",
            photoUrl: item.photo_path ? (signed.get(item.photo_path) ?? null) : null,
            priceCents: item.price_cents,
            quantity: item.quantity,
            claimed: progress.claimed,
            raisedCents: progress.raisedCents,
          };
        }),
      },
    },
  };
}

type PostRow = { id: string; kind: string; name: string; body: string; artist: string; photo_path: string | null; created_at: string };

function toGuestPost(p: PostRow, signed: Map<string, string>) {
  return { id: p.id, name: p.name, body: p.body, artist: p.artist, photoUrl: p.photo_path ? (signed.get(p.photo_path) ?? null) : null, createdAt: p.created_at };
}

/** Approved contributions for the pages this site shows. Pending and hidden posts never leave the server. */
async function loadGuestPosts(weddingId: string, pages: string[]): Promise<PostRow[]> {
  const kinds = [...(pages.includes("guestbook") ? ["note"] : []), ...(pages.includes("songs") ? ["song"] : []), ...(pages.includes("photos") ? ["photo"] : [])];
  // Each kind has its own posting cap. Supabase returns at most 1,000 rows per query.
  const groups = await Promise.all(kinds.map(async (kind) => {
    const rows: PostRow[] = [];
    const cap = kind === "photo" ? 2000 : 1000;
    for (let start = 0; start < cap; start += 1000) {
      const { data, error } = await supabaseAdmin
        .from("guest_posts")
        .select("id,kind,name,body,artist,photo_path,created_at")
        .eq("wedding_id", weddingId)
        .eq("status", "approved")
        .eq("kind", kind)
        .order("created_at", { ascending: false })
        .order("id")
        .range(start, start + 999);
      if (error) throw new Error("Unable to load guest posts");
      rows.push(...data);
      if (data.length < 1000) break;
    }
    return rows;
  }));
  return groups.flat();
}

export interface GuestPostInput {
  slug: string;
  password?: string | undefined;
  kind: "note" | "song";
  name: string;
  body: string;
  artist: string;
}

export type GuestPostResult = { ok: true; status: "pending" | "approved" } | { ok: false; error: string };

function postError(reason: string): GuestPostResult {
  if (reason.includes("full")) return { ok: false, error: "This page has reached its limit. Thank you for wanting to add to it." };
  if (reason.includes("closed")) return { ok: false, error: "The couple isn't accepting these at the moment." };
  return { ok: false, error: "We couldn't save that. Please try again." };
}

export async function addGuestPost(input: GuestPostInput): Promise<GuestPostResult> {
  const wedding = await getPublishedWedding(input.slug);
  if (!wedding || !(await passwordOk(wedding, input.password))) return { ok: false, error: "This wedding site is not available." };
  const { data, error } = await supabaseAdmin.rpc("add_guest_post", { site: wedding.id, post: { kind: input.kind, name: input.name, body: input.body, artist: input.artist } });
  if (error || !data) return postError(error?.message ?? "");
  return { ok: true, status: data === "approved" ? "approved" : "pending" };
}

/** Stores a guest's photo privately, then records it for the couple to review. */
export async function addGuestPhoto(input: { slug: string; password?: string | undefined; name: string; caption: string; file: File }): Promise<GuestPostResult> {
  const wedding = await getPublishedWedding(input.slug);
  if (!wedding || !(await passwordOk(wedding, input.password))) return { ok: false, error: "This wedding site is not available." };
  if (!wedding.guest_photos_open) return postError("closed");
  const { data: page } = await supabaseAdmin.from("site_pages").select("id").eq("wedding_id", wedding.id).eq("type", "photos").eq("visible", true).maybeSingle();
  if (!page) return postError("closed");
  let bytes: Buffer;
  try {
    const { preparePhoto } = await import("./photo-content.server");
    bytes = await preparePhoto(input.file);
  } catch {
    return { ok: false, error: "Use a JPG, PNG or WebP photo under 8 MB." };
  }
  const path = `${wedding.id}/${crypto.randomUUID()}.webp`;
  const stored = await supabaseAdmin.storage.from("wedding-photos").upload(path, bytes, { contentType: "image/webp" });
  if (stored.error) return { ok: false, error: "We couldn't save that photo. Please try again." };
  const { data, error } = await supabaseAdmin.rpc("add_guest_post", { site: wedding.id, post: { kind: "photo", name: input.name, body: input.caption, photo_path: path } });
  if (error || !data) {
    await supabaseAdmin.storage.from("wedding-photos").remove([path]);
    return postError(error?.message ?? "");
  }
  return { ok: true, status: data === "approved" ? "approved" : "pending" };
}

async function loadRegistry(weddingId: string) {
  const [{ data: items }, { data: gifts }] = await Promise.all([
    supabaseAdmin.from("registry_items").select("*").eq("wedding_id", weddingId).order("position").order("created_at"),
    supabaseAdmin.from("gifts").select("item_id,quantity,amount_cents").eq("wedding_id", weddingId).not("item_id", "is", null),
  ]);
  return { items: items ?? [], gifts: gifts ?? [] };
}

export interface RegistryClaim {
  slug: string;
  password?: string | undefined;
  itemId: string;
  name: string;
  email: string;
  quantity: number;
  amountCents: number | null;
  message: string;
}

export type ClaimResult = { ok: true; token: string; paymentNote: string } | { ok: false; error: string };

/** A guest says they are giving an item or contributing to a fund. The site password applies. */
export async function claimRegistryItem(input: RegistryClaim): Promise<ClaimResult> {
  const wedding = await getPublishedWedding(input.slug);
  if (!wedding || !(await passwordOk(wedding, input.password))) return { ok: false, error: "This wedding site is not available." };
  const { data, error } = await supabaseAdmin.rpc("claim_registry_item", {
    site: wedding.id,
    item: input.itemId,
    giver: { name: input.name, email: input.email, quantity: input.quantity, amount_cents: input.amountCents, message: input.message },
  });
  if (error || !data) {
    const reason = error?.message ?? "";
    if (reason.includes("unavailable")) return { ok: false, error: "Someone else has just chosen this gift. Refresh the page to see what is still available." };
    if (reason.includes("amount_required")) return { ok: false, error: "Enter the amount you would like to give." };
    return { ok: false, error: "We couldn't save that. Please try again." };
  }
  // Payment details are only given to guests who have said they are contributing.
  const { data: item } = await supabaseAdmin.from("registry_items").select("payment_note").eq("id", input.itemId).eq("wedding_id", wedding.id).maybeSingle();
  return { ok: true, token: data, paymentNote: item?.payment_note ?? "" };
}

export async function cancelRegistryClaim(slug: string, token: string): Promise<{ ok: boolean }> {
  const wedding = await getPublishedWedding(slug);
  if (!wedding) return { ok: false };
  const { data, error } = await supabaseAdmin.rpc("cancel_registry_claim", { site: wedding.id, token });
  return { ok: !error && data === true };
}

export async function findRegistryClaim(slug: string, token: string, itemId: string, password?: string): Promise<{ exists: boolean; paymentNote: string }> {
  const wedding = await getPublishedWedding(slug);
  if (!wedding || !(await passwordOk(wedding, password))) throw new Error("Site unavailable");
  const { data: page } = await supabaseAdmin.from("site_pages").select("id").eq("wedding_id", wedding.id).eq("type", "registry").eq("visible", true).maybeSingle();
  if (!page) throw new Error("Registry unavailable");
  const { data: gift, error } = await supabaseAdmin.from("gifts").select("item_id").eq("wedding_id", wedding.id).eq("cancel_token", token).eq("source", "guest").maybeSingle();
  // A failed read must not look like a removed claim, or the guest's browser would forget it.
  if (error) throw new Error("Claim lookup failed");
  // A claim the couple removed or moved to another entry no longer belongs to this one.
  if (!gift || gift.item_id !== itemId) return { exists: false, paymentNote: "" };
  const { data: item, error: itemError } = await supabaseAdmin.from("registry_items").select("payment_note").eq("id", itemId).eq("wedding_id", wedding.id).maybeSingle();
  if (itemError || !item) throw new Error("Gift unavailable");
  return { exists: true, paymentNote: item?.payment_note ?? "" };
}

async function buildParty(wedding: { id: string; rsvp_deadline: string | null }, householdId: string): Promise<RsvpParty | null> {
  const { data: household } = await supabaseAdmin.from("households").select("*").eq("id", householdId).eq("wedding_id", wedding.id).maybeSingle();
  if (!household) return null;
  const { data: guests } = await supabaseAdmin.from("guests").select("*").eq("household_id", household.id).order("created_at");
  const guestIds = (guests ?? []).map((g) => g.id);
  const [{ data: events }, { data: invites }, { data: responses }, { data: questions }, { data: answers }] = await Promise.all([
    supabaseAdmin.from("events").select("*").eq("wedding_id", wedding.id).order("position"),
    supabaseAdmin.from("event_invites").select("event_id,guest_id").in("guest_id", guestIds.length ? guestIds : ["00000000-0000-0000-0000-000000000000"]),
    supabaseAdmin.from("rsvp_responses").select("*").in("guest_id", guestIds.length ? guestIds : ["00000000-0000-0000-0000-000000000000"]),
    supabaseAdmin.from("rsvp_questions").select("*").eq("wedding_id", wedding.id).order("position"),
    supabaseAdmin.from("rsvp_answers").select("*").eq("household_id", household.id),
  ]);
  const partyEvents = (events ?? [])
    .map((e) => ({
      id: e.id,
      name: e.name,
      startsAt: e.starts_at,
      venue: e.venue,
      address: e.address,
      description: e.description,
      mealOptions: e.meal_options,
      guestIds: guestIds.filter((id) => isInvited(e, id, invites ?? [])),
    }))
    .filter((e) => e.guestIds.length > 0);
  return {
    token: household.rsvp_token,
    householdName: household.name,
    note: household.note,
    open: isRsvpOpen(wedding.rsvp_deadline, todayIso()),
    deadline: wedding.rsvp_deadline,
    guests: (guests ?? []).map((g) => ({ id: g.id, firstName: g.first_name, lastName: g.last_name, isPlusOne: g.is_plus_one, isChild: g.is_child, dietary: g.dietary })),
    events: partyEvents,
    responses: (responses ?? []).map((r) => ({ eventId: r.event_id, guestId: r.guest_id, response: r.response === "attending" ? "attending" : "declined", mealChoice: r.meal_choice })),
    questions: (questions ?? []).map((q) => ({ id: q.id, audience: q.audience, prompt: q.prompt, answer: (answers ?? []).find((a) => a.question_id === q.id)?.answer ?? "" })),
  };
}

export type LookupResult = { status: "not_found" } | { status: "ok"; parties: RsvpParty[] };

/** A personal link: the token is the credential, so no guest password is asked. */
export async function lookupByToken(slug: string, token: string): Promise<LookupResult> {
  const wedding = await getPublishedWedding(slug);
  if (!wedding) return { status: "not_found" };
  const { data: household } = await supabaseAdmin.from("households").select("id,link_opened_at").eq("rsvp_token", token).eq("wedding_id", wedding.id).maybeSingle();
  if (!household) return { status: "ok", parties: [] };
  if (!household.link_opened_at) {
    await supabaseAdmin.from("households").update({ link_opened_at: new Date().toISOString() }).eq("id", household.id);
  }
  const party = await buildParty(wedding, household.id);
  return { status: "ok", parties: party ? [party] : [] };
}

export interface RsvpSubmission {
  slug: string;
  token: string;
  note: string;
  guests: { id: string; firstName: string; lastName: string; dietary: string }[];
  responses: { eventId: string; guestId: string; response: "attending" | "declined"; mealChoice: string | null }[];
  answers: { questionId: string; answer: string }[];
}

export type SubmitResult = { ok: true } | { ok: false; error: string };

export async function submitRsvp(input: RsvpSubmission): Promise<SubmitResult> {
  const wedding = await getPublishedWedding(input.slug);
  if (!wedding) return { ok: false, error: "This wedding site is not available." };
  if (!isRsvpOpen(wedding.rsvp_deadline, todayIso())) return { ok: false, error: "The RSVP deadline has passed. Please contact the couple directly." };
  const { data: household } = await supabaseAdmin.from("households").select("id").eq("rsvp_token", input.token).eq("wedding_id", wedding.id).maybeSingle();
  if (!household) return { ok: false, error: "We couldn't find your invitation." };
  const party = await buildParty(wedding, household.id);
  if (!party) return { ok: false, error: "We couldn't find your invitation." };

  if (!hasCompleteRsvp(party.events, input.responses)) return { ok: false, error: "Please reply for every guest at each event on your invitation." };

  const guestById = new Map(party.guests.map((g) => [g.id, g]));
  const eventById = new Map(party.events.map((e) => [e.id, e]));
  const rows = [];
  for (const r of input.responses) {
    const event = eventById.get(r.eventId);
    if (!event || !guestById.has(r.guestId) || !event.guestIds.includes(r.guestId)) return { ok: false, error: "That reply doesn't match your invitation." };
    const meal = r.response === "attending" && r.mealChoice && event.mealOptions.includes(r.mealChoice) ? r.mealChoice : null;
    rows.push({ event_id: r.eventId, guest_id: r.guestId, response: r.response, meal_choice: meal });
  }
  const submitted = new Map(input.answers.map((a) => [a.questionId, a.answer]));
  const answers = party.questions.flatMap((q) => {
    const visible = showRsvpQuestion(q.audience, input.responses);
    if (visible && !submitted.has(q.id)) return [];
    return [{ questionId: q.id, answer: visible ? submitted.get(q.id)! : "" }];
  });
  const { error } = await supabaseAdmin.rpc("save_household_reply", {
    site_id: wedding.id,
    invitation: input.token,
    payload: { rows, guests: input.guests, answers, note: input.note },
  });
  return error ? { ok: false, error: "We couldn't save your reply. Reopen your invitation and try again." } : { ok: true };
}

export async function checkGuestLimit(site: string, action: "password" | "lookup" | "reply" | "gift" | "post" | "photo" | "view") {
  const { getRequestHeader, getRequestIP } = await import("@tanstack/react-start/server");
  const { createHmac } = await import("node:crypto");
  const address = getRequestHeader("x-forwarded-for")?.split(",").at(-1)?.trim() || getRequestIP() || "unknown";
  const client = createHmac("sha256", process.env["SUPABASE_SERVICE_ROLE_KEY"]!)
    .update(address).digest("hex");
  const { data, error } = await supabaseAdmin.rpc("allow_guest_request", { site, client, action });
  if (error || !data) throw new Error("Please wait a minute before trying again.");
}

export async function collectContact(slug:string,password:string|undefined,details:Record<string,string>) {
  const wedding=await getPublishedWedding(slug);
  if(!wedding || !(await passwordOk(wedding,password))) return false;
  const {error}=await supabaseAdmin.rpc("submit_contact",{site:wedding.id,details});
  return !error;
}

/** The write-only key is delivered after unlock. The database also checks publication and visibility. */
export async function countView(slug:string, viewKey:string, page:string) {
  await supabaseAdmin.rpc("count_site_view",{site_slug:slug,view_key_input:viewKey,page_type:page});
}
