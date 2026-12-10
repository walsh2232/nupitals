// Server-only: everything signed-out guests can reach. Uses the admin client, so every
// function here checks publication, the guest password and household ownership itself.
import { supabaseAdmin } from "@/integrations/supabase/admin.server";
import { isPageType, parseContent, type RsvpParty, type SiteData } from "./site-types";
import { isPremiumStatus } from "./billing-rules";
import { THEMES } from "./themes";
import { effectiveTheme, findHouseholdIdsByName, hasCompleteRsvp, isWeddingPhotoPath, isInvited, isRsvpOpen, todayIso } from "./wedding-rules";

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

async function hasPremium(weddingId: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from("wedding_plans").select("status").eq("wedding_id", weddingId).maybeSingle();
  return isPremiumStatus(data?.status);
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
  const premium = await hasPremium(wedding.id);
  const theme = effectiveTheme(wedding.theme, premium, THEMES);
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
    supabaseAdmin.from("events").select("id,name,starts_at,venue,address,description,position").eq("wedding_id", wedding.id).order("position"),
  ]);
  const parsed = (pages ?? []).flatMap((p) => (isPageType(p.type) ? [{ type: p.type, title: p.title, content: parseContent(p.content) }] : []));
  const homeContent = parsed.find((p) => p.type === "home")?.content;
  const paths = parsed.flatMap((p) => p.content.photos.map((ph) => ph.path));
  if (wedding.hero_image_url) paths.push(wedding.hero_image_url);
  const signed = await signPaths(wedding.id, paths);
  for (const p of parsed) {
    p.content.photos = p.content.photos.map((ph) => ({ ...ph, url: signed.get(ph.path) ?? "" })).filter((ph) => ph.url);
  }
  return {
    status: "ok",
    hidden: wedding.privacy !== "public",
    site: {
      slug: wedding.slug,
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
      showBranding: !premium,
      rsvpDeadline: wedding.rsvp_deadline,
      pages: parsed,
      events: (events ?? []).map((e) => ({ id: e.id, name: e.name, startsAt: e.starts_at, venue: e.venue, address: e.address, description: e.description })),
    },
  };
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
    questions: (questions ?? []).map((q) => ({ id: q.id, prompt: q.prompt, answer: (answers ?? []).find((a) => a.question_id === q.id)?.answer ?? "" })),
  };
}

export type LookupResult = { status: "not_found" } | { status: "locked" } | { status: "use_link" } | { status: "ok"; parties: RsvpParty[] };

/** Finds the caller's own household by exact full name. Never returns anyone else's. */
export async function lookupByName(slug: string, name: string, password: string | undefined): Promise<LookupResult> {
  const wedding = await getPublishedWedding(slug);
  if (!wedding) return { status: "not_found" };
  if (!(await passwordOk(wedding, password))) return { status: "locked" };
  const matches = new Set<string>();
  let after: string | undefined;
  // Check every page before releasing a household's credentials. Duplicate names
  // can occur on different pages, including beyond the API's row limit.
  while (true) {
    let query = supabaseAdmin.from("guests").select("id,household_id,first_name,last_name")
      .eq("wedding_id", wedding.id).order("id").limit(500);
    if (after) query = query.gt("id", after);
    const { data: guests, error } = await query;
    if (error) throw new Error("Unable to look up the invitation.");
    const last = guests.at(-1);
    if (!last) break;
    for (const id of findHouseholdIdsByName(guests, name)) matches.add(id);
    if (matches.size > 1) return { status: "use_link" };
    after = last.id;
  }
  const [id] = matches;
  const party = id ? await buildParty(wedding, id) : null;
  return { status: "ok", parties: party ? [party] : [] };
}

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
    rows.push({ wedding_id: wedding.id, event_id: r.eventId, guest_id: r.guestId, response: r.response, meal_choice: meal, updated_at: new Date().toISOString() });
  }
  if (rows.length > 0) {
    const { error } = await supabaseAdmin.from("rsvp_responses").upsert(rows, { onConflict: "event_id,guest_id" });
    if (error) return { ok: false, error: "We couldn't save your reply. Please try again." };
  }
  for (const g of input.guests) {
    const known = guestById.get(g.id);
    if (!known) continue;
    // Only an unnamed plus-one may be named by the guest; invited names stay as the couple wrote them.
    const patch = known.isPlusOne ? { dietary: g.dietary, first_name: g.firstName.trim(), last_name: g.lastName.trim() } : { dietary: g.dietary };
    await supabaseAdmin.from("guests").update(patch).eq("id", g.id).eq("household_id", household.id).throwOnError();
  }
  const questionIds = new Set(party.questions.map((q) => q.id));
  const answers = input.answers.filter((a) => questionIds.has(a.questionId)).map((a) => ({ wedding_id: wedding.id, question_id: a.questionId, household_id: household.id, answer: a.answer }));
  if (answers.length > 0) await supabaseAdmin.from("rsvp_answers").upsert(answers, { onConflict: "question_id,household_id" }).throwOnError();
  await supabaseAdmin.from("households").update({ note: input.note, responded_at: new Date().toISOString() }).eq("id", household.id).select("id").single().throwOnError();
  return { ok: true };
}
