// Pure rules shared by the dashboard, the public site and server code. Covered by src/test/wedding-rules.test.ts.
import type { RsvpParty } from "./site-types";

const RESERVED_SLUGS = new Set(["new", "admin", "api", "demo", "www"]);

function stripAccents(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

/** Suggests a web address from the couple's first names: "Emma", "Noah" -> "emma-and-noah". */
export function suggestSlug(partnerOne: string, partnerTwo: string): string {
  const part = (v: string) =>
    stripAccents(v.trim().split(/\s+/)[0] ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
  const a = part(partnerOne);
  const b = part(partnerTwo);
  return [a, b].filter(Boolean).join("-and-");
}

/** A web address is 3-50 characters: lowercase letters, digits and single hyphens between them. */
export function isValidSlug(slug: string): boolean {
  if (slug.length < 3 || slug.length > 50) return false;
  if (RESERVED_SLUGS.has(slug)) return false;
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}

/** Guests can reply (and change replies) through the end of the deadline day. No deadline means always open. */
export function isRsvpOpen(deadline: string | null, today: string): boolean {
  if (!deadline) return true;
  return today <= deadline;
}

/** Calendar date on the planner's device, including around UTC midnight. */
export function localDate(now: Date = new Date()): string {
  return todayIso(new Date(now.getTime() - now.getTimezoneOffset() * 60000));
}

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function normalizeName(value: string): string {
  return stripAccents(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export interface NamedGuest {
  household_id: string;
  first_name: string;
  last_name: string;
}

/**
 * Households whose guest matches the full name exactly (ignoring case, accents and punctuation).
 * A first name alone never matches, so nobody can browse the guest list.
 */
export function findHouseholdIdsByName(guests: NamedGuest[], query: string): string[] {
  const wanted = normalizeName(query);
  if (!wanted.includes(" ")) return [];
  const ids = new Set<string>();
  for (const g of guests) {
    if (!g.first_name.trim() || !g.last_name.trim()) continue;
    if (normalizeName(`${g.first_name} ${g.last_name}`) === wanted) ids.add(g.household_id);
  }
  return [...ids];
}

export interface InviteEvent {
  id: string;
  invite_all: boolean;
}

/** A guest is invited to an event when it is open to everyone or they were picked for it. */
export function isInvited(event: InviteEvent, guestId: string, invites: { event_id: string; guest_id: string }[]): boolean {
  if (event.invite_all) return true;
  return invites.some((i) => i.event_id === event.id && i.guest_id === guestId);
}

export interface ResponseRow {
  event_id: string;
  guest_id: string;
  response: string;
  meal_choice: string | null;
}

export interface EventTotals {
  eventId: string;
  invited: number;
  attending: number;
  declined: number;
  awaiting: number;
  meals: Record<string, number>;
}

export interface Totals {
  invited: number;
  attending: number;
  declined: number;
  awaiting: number;
  byEvent: EventTotals[];
}

const pairKey = (eventId: string, guestId: string) => `${eventId}:${guestId}`;

/** Old responses can survive changes to the invitation list. */
export function currentReplies(
  events: InviteEvent[],
  invites: { event_id: string; guest_id: string }[],
  responses: ResponseRow[],
) {
  const open = new Set(events.filter((event) => event.invite_all).map((event) => event.id));
  const current = new Set(events.map((event) => event.id));
  const invited = new Set(invites.filter((row) => current.has(row.event_id))
    .map((row) => pairKey(row.event_id, row.guest_id)));
  return responses.filter((row) => open.has(row.event_id) || invited.has(pairKey(row.event_id, row.guest_id)));
}

/**
 * Headline totals count each guest once: attending if they said yes to any event,
 * declined if they replied and said yes to none, awaiting if they have not replied.
 */
export function computeTotals(
  guestIds: string[],
  events: InviteEvent[],
  invites: { event_id: string; guest_id: string }[],
  responses: ResponseRow[],
): Totals {
  const byGuest = new Map<string, ResponseRow[]>();
  for (const r of currentReplies(events, invites, responses)) {
    const list = byGuest.get(r.guest_id) ?? [];
    list.push(r);
    byGuest.set(r.guest_id, list);
  }
  let attending = 0;
  let declined = 0;
  for (const id of guestIds) {
    const rows = byGuest.get(id) ?? [];
    if (rows.length === 0) continue;
    if (rows.some((r) => r.response === "attending")) attending += 1;
    else declined += 1;
  }
  const byEvent = events.map((event): EventTotals => {
    const picked = new Set(invites.filter((i) => i.event_id === event.id).map((i) => i.guest_id));
    const invitedIds = event.invite_all ? guestIds : guestIds.filter((id) => picked.has(id));
    const meals: Record<string, number> = Object.create(null);
    let yes = 0;
    let no = 0;
    for (const id of invitedIds) {
      const row = (byGuest.get(id) ?? []).find((r) => r.event_id === event.id);
      if (!row) continue;
      if (row.response === "attending") {
        yes += 1;
        if (row.meal_choice) meals[row.meal_choice] = (meals[row.meal_choice] ?? 0) + 1;
      } else no += 1;
    }
    return { eventId: event.id, invited: invitedIds.length, attending: yes, declined: no, awaiting: invitedIds.length - yes - no, meals };
  });
  return { invited: guestIds.length, attending, declined, awaiting: guestIds.length - attending - declined, byEvent };
}

// ---- Spreadsheets ----

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}

export interface ImportedGuest {
  firstName: string;
  lastName: string;
  email: string | null;
  household: string;
  householdKey: string;
  isChild?: boolean;
  isPlusOne?: boolean;
  tags: string[];
}

const HEADER_ALIASES: Record<string, string[]> = {
  first: ["first name", "firstname", "first", "given name"],
  last: ["last name", "lastname", "last", "surname", "family name"],
  name: ["name", "full name", "guest", "guest name"],
  email: ["email", "e-mail", "email address"],
  householdKey: ["household number"],
  child: ["child", "is child"],
  plus: ["plus-one", "plus one", "is plus one"],
  household: ["household", "party", "family", "group name", "invitation"],
  tags: ["tags", "tag", "label", "labels", "group", "side"],
};

/**
 * Maps a guest spreadsheet to guests. The first row is the header. Accepts either
 * "First name"/"Last name" columns or a single "Name" column. Guests sharing a
 * "Household" value are grouped; without one each guest gets their own household.
 */
export function mapGuestCsv(text: string): ImportedGuest[] {
  const rows = parseCsv(text);
  const header = rows[0];
  if (!header) return [];
  const index: Record<string, number> = {};
  header.forEach((h, i) => {
    const key = h.trim().toLowerCase();
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(key) && index[field] === undefined) index[field] = i;
    }
  });
  const at = (row: string[], field: string) => {
    const i = index[field];
    return i === undefined ? "" : (row[i] ?? "").trim();
  };
  const out: ImportedGuest[] = [];
  for (const row of rows.slice(1)) {
    let firstName = at(row, "first");
    let lastName = at(row, "last");
    if (!firstName && !lastName) {
      const parts = at(row, "name").split(/\s+/).filter(Boolean);
      firstName = parts[0] ?? "";
      lastName = parts.slice(1).join(" ");
    }
    const isPlusOne = /^(1|yes|true|y)$/i.test(at(row, "plus"));
    const isChild = /^(1|yes|true|y)$/i.test(at(row, "child"));
    if (!firstName && !lastName && !(isPlusOne && at(row, "household"))) continue;
    const email = at(row, "email");
    const fullName = `${firstName} ${lastName}`.trim();
    out.push({
      firstName,
      lastName,
      email: email || null,
      ...(isChild ? { isChild: true } : {}),
      ...(isPlusOne ? { isPlusOne: true } : {}),
      household: at(row, "household") || fullName,
      // A name alone must never combine two unrelated guests on one invitation.
      householdKey: at(row, "householdKey") ? "number:" + at(row, "householdKey")
        : at(row, "household") ? "group:" + at(row, "household") : "row:" + out.length,
      tags: at(row, "tags")
        .split(/[;|]/)
        .map((t) => t.trim())
        .filter(Boolean),
    });
  }
  return out;
}

export function reviewGuestImport(
  imported: ImportedGuest[],
  existing: { first_name: string; last_name: string; email: string | null }[],
) {
  const groups = new Map<string, ImportedGuest[]>();
  const nameKey = (fullName: string) => stripAccents(fullName).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const names = new Set(existing.map((guest) => nameKey(`${guest.first_name} ${guest.last_name}`)));
  const emails = new Set(existing.map((guest) => guest.email?.trim().toLowerCase()));
  const warnings: string[] = [];
  for (const guest of imported) {
    const group = groups.get(guest.householdKey);
    if (group) group.push(guest);
    else groups.set(guest.householdKey, [guest]);

    const fullName = `${guest.firstName} ${guest.lastName}`.trim();
    const name = nameKey(fullName);
    const email = guest.email?.trim().toLowerCase();
    if (name && names.has(name)) warnings.push(`${fullName} matches a name on the guest list or earlier in this file.`);
    if (email && emails.has(email)) warnings.push(`${fullName || guest.household} shares ${guest.email} with another guest.`);
    if (name) names.add(name);
    if (email) emails.add(email);
  }
  return { groups: Array.from(groups.values()), warnings };
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const cell = (v: string | number | null | undefined) => {
    const raw = v == null ? "" : String(v);
    // Spreadsheet applications may interpret user-supplied strings as formulas.
    const s = typeof v === "string" && /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(raw) ? `'${raw}` : raw;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return rows.map((r) => r.map(cell).join(",")).join("\r\n");
}

type ReplyHousehold = { id: string; responded_at: string | null };
type ReplyGuest = { id?: string; household_id: string };
type ReplySchedule = {
  events: InviteEvent[];
  invites: { event_id: string; guest_id: string }[];
  responses: { event_id: string; guest_id: string; response: string }[];
};

export type HouseholdReplyStatus = "no-invitation" | "awaiting" | "partial" | "complete";

/** Track current invitations, not just whether a household ever submitted the form. */
export function householdReplyStatuses(
  households: ReplyHousehold[],
  guests: ReplyGuest[],
  schedule?: ReplySchedule,
): Map<string, HouseholdReplyStatus> {
  if (!schedule?.events.length) {
    // A site without events can still use RSVP to collect answers or contact details.
    return new Map(households.map((h) => [h.id, h.responded_at ? "complete" : "awaiting"]));
  }

  const invited = new Set(schedule.invites.map((i) => pairKey(i.event_id, i.guest_id)));
  const answered = new Set(schedule.responses
    .filter((r) => r.response === "attending" || r.response === "declined")
    .map((r) => pairKey(r.event_id, r.guest_id)));

  const counts = new Map(households.map((h) => [h.id, { expected: 0, replied: 0 }]));
  for (const guest of guests) {
    const count = counts.get(guest.household_id);
    if (!count || !guest.id) continue;
    for (const event of schedule.events) {
      const key = pairKey(event.id, guest.id);
      if (!event.invite_all && !invited.has(key)) continue;
      count.expected++;
      if (answered.has(key)) count.replied++;
    }
  }

  return new Map([...counts].map(([id, { expected, replied }]) => [
    id, expected === 0 ? "no-invitation" : replied === expected ? "complete" : replied === 0 ? "awaiting" : "partial",
  ]));
}

/** Which households a message goes to: everyone, a label, or those who have not fully replied. */
export function selectAudience(
  audience: string,
  households: ReplyHousehold[],
  guests: (ReplyGuest & { tags: string[] })[],
  schedule?: ReplySchedule,
): string[] {
  if (audience === "all") return households.map((h) => h.id);
  if (audience === "pending") {
    return [...householdReplyStatuses(households, guests, schedule)]
      .filter(([, status]) => status === "awaiting" || status === "partial")
      .map(([id]) => id);
  }
  if (audience.startsWith("tag:")) {
    const tag = audience.slice(4).toLowerCase();
    const ids = new Set(guests.filter((g) => g.tags.some((t) => t.toLowerCase() === tag)).map((g) => g.household_id));
    return households.filter((h) => ids.has(h.id)).map((h) => h.id);
  }
  const [filter, eventId] = audience.split(":");
  const event = schedule?.events.find((e) => e.id === eventId);
  if (!schedule || !event) return [];
  const invited = new Set(schedule.invites.filter((i) => i.event_id === eventId).map((i) => i.guest_id));
  const responses = new Map(schedule.responses.filter((r) => r.event_id === eventId).map((r) => [r.guest_id, r.response]));
  const selected = new Set<string>();
  for (const guest of guests) {
    if (!guest.id || (!event.invite_all && !invited.has(guest.id))) continue;
    const reply = responses.get(guest.id);
    if (filter === "invited" || (filter === "attending" && reply === "attending") || (filter === "waiting" && !reply)) {
      selected.add(guest.household_id);
    }
  }
  return households.filter((h) => selected.has(h.id)).map((h) => h.id);
}

type MessageEmailGuest = { id: string; household_id: string; created_at: string; email: string | null };
type EmailReadiness = "missing" | "malformed" | "ambiguous" | "ready";

/** Classify the email chosen by prepare_household_messages for each selected household. */
export function householdEmailReadiness(
  selected: string[],
  households: { id: string }[],
  guests: MessageEmailGuest[],
): Record<EmailReadiness, number> {
  const householdIds = new Set(households.map((h) => h.id));
  const chosen = new Map<string, MessageEmailGuest>();
  const owners = new Map<string, Set<string>>();
  const fraction = (value: string) => (value.match(/\.(\d+)/)?.[1] ?? "").padEnd(6, "0").slice(3, 6);
  for (const guest of guests) {
    if (!householdIds.has(guest.household_id) || guest.email === null || guest.email === "") continue;
    const previous = chosen.get(guest.household_id);
    const time = Date.parse(guest.created_at);
    const previousTime = previous ? Date.parse(previous.created_at) : 0;
    if (!previous || time < previousTime || (time === previousTime &&
      (fraction(guest.created_at) < fraction(previous.created_at) ||
       (fraction(guest.created_at) === fraction(previous.created_at) && guest.id < previous.id)))) {
      chosen.set(guest.household_id, guest);
    }
    const address = guest.email.trim().toLowerCase();
    const addressOwners = owners.get(address) ?? new Set<string>();
    addressOwners.add(guest.household_id);
    owners.set(address, addressOwners);
  }

  const counts: Record<EmailReadiness, number> = { missing: 0, malformed: 0, ambiguous: 0, ready: 0 };
  for (const id of new Set(selected)) {
    if (!householdIds.has(id)) continue;
    const email = chosen.get(id)?.email;
    const address = email?.trim() ?? "";
    if (email && Array.from(email).some((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || (code >= 127 && code <= 159) || code === 0x2028 || code === 0x2029;
    })) counts.malformed++;
    else if (!address) counts.missing++;
    else if (address.length > 254 || !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(address) || address.indexOf("@") > 64) counts.malformed++;
    else if ((owners.get(address.toLowerCase())?.size ?? 0) > 1) counts.ambiguous++;
    else counts.ready++;
  }
  return counts;
}

/** Every invited guest replies to every event on their invitation, with no duplicate or foreign replies. */
export function hasCompleteRsvp(
  events: { id: string; guestIds: string[] }[],
  replies: { eventId: string; guestId: string }[],
): boolean {
  const expected = new Set(events.flatMap((e) => e.guestIds.map((id) => `${e.id}:${id}`)));
  const actual = new Set(replies.map((r) => `${r.eventId}:${r.guestId}`));
  if (actual.size !== replies.length || expected.size !== actual.size) return false;
  return [...expected].every((key) => actual.has(key));
}

/** A stored wedding photo is a file directly inside that wedding's own folder. */
export function isWeddingPhotoPath(weddingId: string, path: string): boolean {
  if (!path.startsWith(`${weddingId}/`)) return false;
  const file = path.slice(weddingId.length + 1);
  return file.length > 0 && !file.includes("/") && file !== "." && file !== "..";
}


// ---- Calendar ----

/** Venue wall-clock time as a calendar stamp with no time zone: "2027-06-12T16:00:00Z" -> "20270612T160000". */
export function calendarStamp(iso: string, addHours = 0): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() + addHours * 3_600_000).toISOString().slice(0, 19).replace(/[-:]/g, "");
}

function icsText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/([;,])/g, "\\$1").replace(/\r\n|\r|\n/g, "\\n");
}

function foldCalendarLine(line: string, encoder: TextEncoder): string {
  const chunks: string[] = [];
  let chunk = "";
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > 75) {
      chunks.push(chunk);
      chunk = " ";
      bytes = 1;
    }
    chunk += character;
    bytes += size;
  }
  chunks.push(chunk);
  return chunks.join("\r\n");
}

export interface CalendarEvent {
  id: string;
  name: string;
  startsAt: string | null;
  venue: string;
  address: string;
  description: string;
}

/** Only current invitation pairs can contribute to the saved itinerary. */
export function savedItinerary(party: RsvpParty) {
  const attending = new Set(
    party.responses
      .filter((reply) => reply.response === "attending")
      .map((reply) => `${reply.eventId}:${reply.guestId}`),
  );
  const entries = party.events.flatMap((event) => {
    const guests = party.guests.filter(
      (guest) => event.guestIds.includes(guest.id) && attending.has(`${event.id}:${guest.id}`),
    );
    return guests.length ? [{ event, guests }] : [];
  });
  const time = (event: CalendarEvent) => {
    const timestamp = Date.parse(event.startsAt ?? "");
    return Number.isFinite(timestamp) ? timestamp : Infinity;
  };
  return entries.sort((a, b) => time(a.event) - time(b.event));
}

/** Events are assumed to last two hours. */
function calendarDetails(event: CalendarEvent, title: string) {
  if (!event.startsAt) return null;
  const start = calendarStamp(event.startsAt);
  const end = calendarStamp(event.startsAt, 2);
  if (!start || !end) return null;
  const place = [event.venue, event.address].filter(Boolean).join(", ");
  const summary = `${event.name} — ${title}`;
  return { id: event.id, start, end, place, summary, description: event.description };
}

type ScheduledEvent = NonNullable<ReturnType<typeof calendarDetails>>;

function calendarLink(events: ScheduledEvent[], stamp: string) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Nupitals//Wedding//EN",
    ...events.flatMap(({ id, start, end, summary, place, description }) => [
      "BEGIN:VEVENT",
      `UID:${id}@everly`,
      `DTSTAMP:${stamp}Z`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      "CLASS:PRIVATE",
      `SUMMARY:${icsText(summary)}`,
      ...(place ? [`LOCATION:${icsText(place)}`] : []),
      ...(description ? [`DESCRIPTION:${icsText(description)}`] : []),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  const encoder = new TextEncoder();
  const ics = lines.map((line) => foldCalendarLine(line, encoder)).join("\r\n") + "\r\n";
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

export function itineraryCalendar(events: CalendarEvent[], title: string, now = new Date()) {
  const scheduled = events.map((event) => calendarDetails(event, title)).filter((item) => item !== null);
  return {
    count: scheduled.length,
    ics: scheduled.length ? calendarLink(scheduled, calendarStamp(now.toISOString())!) : null,
  };
}

export function eventCalendar(event: CalendarEvent, title: string) {
  const details = calendarDetails(event, title);
  if (!details) return null;
  const { start, end, place, summary } = details;
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: summary, dates: `${start}/${end}`, location: place, details: event.description }).toString()}`;
  const filename = `${event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event"}.ics`;
  return { google, ics: calendarLink([details], start), filename };
}

export function directionsUrl(venue: string, address: string): string | null {
  const place = [venue, address].filter(Boolean).join(", ");
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;
}

// ---- Seating ----

/** Guests who replied and said yes to nothing. They are left out of the seating chart. */
export function declinedGuestIds(guestIds: string[], responses: { guest_id: string; response: string }[]): string[] {
  return guestIds.filter((id) => {
    const rows = responses.filter((r) => r.guest_id === id);
    return rows.length > 0 && !rows.some((r) => r.response === "attending");
  });
}

/** Plan with the guest list until events exist, then use current invitations. */
export function seatingGuestIds(
  guestIds: string[],
  events: InviteEvent[],
  invites: { event_id: string; guest_id: string }[],
) {
  if (events.length === 0 || events.some((event) => event.invite_all)) return guestIds;
  const eventIds = new Set(events.map((event) => event.id));
  const invited = new Set(
    invites.filter((row) => eventIds.has(row.event_id)).map((row) => row.guest_id),
  );
  return guestIds.filter((id) => invited.has(id));
}

// Losing an invitation excludes a guest from new placements, but an existing seat
// stays occupied until the couple explicitly releases it.
export function seatingEligibility(
  guestIds: string[],
  events: InviteEvent[],
  invites: { event_id: string; guest_id: string }[],
  responses: ResponseRow[],
) {
  const invitedIds = seatingGuestIds(guestIds, events, invites);
  const invited = new Set(invitedIds);
  const declined = declinedGuestIds(invitedIds, currentReplies(events, invites, responses));
  const excluded = [...declined, ...guestIds.filter((id) => !invited.has(id))];
  return { invited, declined, excluded };
}

export interface SeatingSummary {
  tables: { tableId: string; guestIds: string[]; capacity: number; free: number; over: boolean }[];
  /** Eligible guests still waiting for a seat. */
  unseated: string[];
  seated: number;
}

export function seatingSummary(
  tables: { id: string; capacity: number }[],
  assignments: { table_id: string; guest_id: string }[],
  guestIds: string[],
  excluded: string[],
): SeatingSummary {
  const known = new Set(guestIds);
  const tableIds = new Set(tables.map((t) => t.id));
  const valid = assignments.filter((a) => known.has(a.guest_id) && tableIds.has(a.table_id));
  const seatedIds = new Set(valid.map((a) => a.guest_id));
  const out = new Set(excluded);
  return {
    tables: tables.map((t) => {
      const ids = valid.filter((a) => a.table_id === t.id).map((a) => a.guest_id);
      return { tableId: t.id, guestIds: ids, capacity: t.capacity, free: Math.max(0, t.capacity - ids.length), over: ids.length > t.capacity };
    }),
    unseated: guestIds.filter((id) => !seatedIds.has(id) && !out.has(id)),
    seated: seatedIds.size,
  };
}

/**
 * Fills free seats with guests still to seat, keeping each household at one table when a table
 * has room for all of them and splitting a household only when none does.
 */
export function autoSeat(
  tables: { id: string; capacity: number }[],
  assignments: { table_id: string; guest_id: string }[],
  guests: { id: string; household_id: string }[],
  excluded: string[],
  keepTogether = false,
): { table_id: string; guest_id: string }[] {
  const summary = seatingSummary(
    tables,
    assignments,
    guests.map((g) => g.id),
    excluded,
  );
  const free = new Map(summary.tables.map((t) => [t.tableId, t.free]));
  const waiting = new Set(summary.unseated);
  const groups = new Map<string, string[]>();
  const householdByGuest = new Map(guests.map((g) => [g.id, g.household_id]));
  const assigned = new Map<string, Set<string>>();
  for (const seat of assignments) {
    const household = householdByGuest.get(seat.guest_id);
    if (!household || !free.has(seat.table_id)) continue;
    const locations = assigned.get(household) ?? new Set<string>();
    locations.add(seat.table_id);
    assigned.set(household, locations);
  }
  for (const g of guests) {
    if (!waiting.has(g.id)) continue;
    groups.set(g.household_id, [...(groups.get(g.household_id) ?? []), g.id]);
  }
  const out: { table_id: string; guest_id: string }[] = [];
  const place = (tableId: string, guestId: string) => {
    out.push({ table_id: tableId, guest_id: guestId });
    free.set(tableId, (free.get(tableId) ?? 0) - 1);
  };
  for (const [household, ids] of groups) {
    const existing = assigned.get(household);
    const fits = (t: { id: string }) => (free.get(t.id) ?? 0) >= ids.length;
    const familyTable = existing && tables.find((t) => existing.has(t.id) && fits(t));
    if (keepTogether && existing && (existing.size > 1 || !familyTable)) continue;
    const together = familyTable ?? tables.find(fits);
    if (keepTogether && !together) continue;
    for (const id of ids) {
      const table = together ?? tables.find((t) => (free.get(t.id) ?? 0) > 0);
      if (table) place(table.id, id);
    }
  }
  return out;
}

export function seatingPreview(
  tables: { id: string; name: string; capacity: number }[],
  seats: { table_id: string; guest_id: string }[],
  guests: { id: string; household_id: string }[],
  excluded: string[],
  keepTogether: boolean,
) {
  const placements = autoSeat(tables, seats, guests, excluded, keepTogether);
  const placedIds = new Set(placements.map((seat) => seat.guest_id));
  const after = seatingSummary(
    tables,
    [...seats, ...placements],
    guests.map((g) => g.id),
    excluded,
  );
  const householdByGuest = new Map(guests.map((guest) => [guest.id, guest.household_id]));
  const firstTable = new Map<string, string>();
  const split = new Set<string>();
  const additions = after.tables.flatMap((table, index) => {
    for (const id of table.guestIds) {
      const household = householdByGuest.get(id)!;
      const first = firstTable.get(household);
      if (first && first !== table.tableId) split.add(household);
      firstTable.set(household, table.tableId);
    }
    const added = table.guestIds.filter((id) => placedIds.has(id));
    return added.length ? [{ ...table, name: tables[index]!.name, added }] : [];
  });
  const affected = new Set(placements.map((seat) => householdByGuest.get(seat.guest_id)!));
  const splitHouseholds = [...split].filter((household) => affected.has(household));
  return { placements, additions, splitHouseholds, remaining: after.unseated };
}

/** Never navigate to a pasted URL. Only use the invitation for this site. */
export function invitationToken(value: string, slug: string, origin: string) {
  try {
    const url = new URL(value.trim());
    const token = url.searchParams.get("t");
    return url.origin === origin && url.pathname === `/w/${slug}/rsvp` &&
      token && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token) ? token : null;
  } catch {
    return null;
  }
}

export const contactQuestions = [
  { label: "Email", prompt: "Email for wedding updates (optional)", type: "email", autoComplete: "email" },
  { label: "Phone", prompt: "Phone for wedding updates (optional)", type: "tel", autoComplete: "tel" },
  { label: "Mailing address", prompt: "Full mailing address, including postal code and country (optional)", type: "address", autoComplete: "street-address" },
] as const;

export function contactSheet(
  households: { id: string; name: string }[],
  questions: { id: string; prompt: string }[],
  answers: { household_id: string; question_id: string; answer: string }[],
) {
  const columns = contactQuestions.flatMap((field) => {
    const question = questions.find((q) => q.prompt === field.prompt);
    return question ? [{ id: question.id, label: field.label }] : [];
  });
  const values = new Map(answers.map((a) => [a.household_id + ":" + a.question_id, a.answer.trim()]));
  const rows = households.flatMap((household) => {
    const fields = columns.map((column) => values.get(household.id + ":" + column.id) ?? "");
    return fields.some(Boolean) ? [[household.name, ...fields]] : [];
  });
  return { count: rows.length, csv: toCsv([["Household", ...columns.map((c) => c.label)], ...rows]) };
}

/** Questions are answered once per household, across all invited events. */
export function showRsvpQuestion(audience: string, replies: { response: string | null }[]) {
  if (audience === "all") return true;
  if (audience === "attending") return replies.some((r) => r.response === "attending");
  return audience === "declined" && replies.length > 0 && replies.every((r) => r.response === "declined");
}

export const CURRENCIES = ["USD", "EUR", "GBP", "AUD", "CAD", "NZD", "CHF", "SEK", "NOK", "DKK", "SGD", "ZAR"] as const;

/** Reads an amount typed by a person ("1,250.50", "40") into minor units, or null when it isn't a usable amount. */
export function parseMoney(text: string, locale: "en" | "es" = "en"): number | null {
  const typed = text.trim().replace(/\s/g, "").replace(/^[.,](?=\d{1,2}$)/, "0$&");
  const spanishGrouping = locale === "es" && /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(typed);
  // Accept Spanish grouping and keep decimal-comma and decimal-point inputs usable.
  const normalized = spanishGrouping ? typed.replaceAll(".", "") : typed;
  const decimal = normalized.replace(/^(\d+),(\d{1,2})$/, "$1.$2");
  const cleaned = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(decimal)
    ? decimal.replaceAll(",", "")
    : decimal;
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return cents > 100_000_000 ? null : cents;
}

export function formatMoney(cents: number, currency: string): string {
  const whole = cents % 100 === 0;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(whole ? 0 : 2)} ${currency}`;
  }
}

/** Links shown to guests must be plain https addresses without embedded credentials. */
export function isSafeLink(value: string): boolean {
  if (!/^https:\/\/[^/\\\s]/i.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

export interface RegistryProgress {
  /** Gifts already spoken for, never more than the quantity wanted. */
  claimed: number;
  remaining: number;
  /** Total pledged to a fund, in minor units. */
  raisedCents: number;
  /** 0 to 100 toward a fund's goal, or null when the fund has no goal. */
  percent: number | null;
}

export function registryProgress(
  item: { id: string; kind: string; quantity: number; price_cents: number | null },
  gifts: { item_id: string | null; quantity: number; amount_cents: number | null }[],
): RegistryProgress {
  const mine = gifts.filter((g) => g.item_id === item.id);
  const raisedCents = mine.reduce((sum, g) => sum + (g.amount_cents ?? 0), 0);
  if (item.kind === "fund") {
    const percent = item.price_cents && item.price_cents > 0 ? Math.min(100, Math.floor((raisedCents / item.price_cents) * 100)) : null;
    return { claimed: mine.length, remaining: 1, raisedCents, percent };
  }
  const claimed = Math.min(item.quantity, mine.reduce((sum, g) => sum + g.quantity, 0));
  return { claimed, remaining: item.quantity - claimed, raisedCents, percent: null };
}

export interface GiftSummary {
  gifts: number;
  pledgedCents: number;
  awaitingThanks: number;
}

export function giftSummary(gifts: { amount_cents: number | null; thanked_at: string | null }[]): GiftSummary {
  return {
    gifts: gifts.length,
    pledgedCents: gifts.reduce((sum, g) => sum + (g.amount_cents ?? 0), 0),
    awaitingThanks: gifts.filter((g) => !g.thanked_at).length,
  };
}

export function giftsCsv(
  gifts: { title: string; kind: string; giver_name: string; giver_email: string; quantity: number; amount_cents: number | null; message: string; received_at: string | null; thanked_at: string | null; created_at: string }[],
  currency: string,
): string {
  return toCsv([
    ["From", "Email", "Gift", "Type", "Quantity", `Amount (${currency})`, "Message", "Added", "Received", "Thanked"],
    ...gifts.map((g) => [
      g.giver_name,
      g.giver_email,
      g.title,
      g.kind === "fund" ? "Fund" : g.kind === "gift" ? "Registry gift" : "Other gift",
      g.quantity,
      g.amount_cents === null ? "" : (g.amount_cents / 100).toFixed(2),
      g.message,
      g.created_at.slice(0, 10),
      g.received_at ? "Yes" : "No",
      g.thanked_at ? "Yes" : "No",
    ]),
  ]);
}

export interface GuestPostSummary {
  pending: number;
  notes: number;
  songs: number;
  photos: number;
}

/** Counts for the guest posts dashboard. Hidden posts are not counted as received content. */
export function guestPostSummary(posts: { kind: string; status: string }[]): GuestPostSummary {
  const shown = posts.filter((p) => p.status !== "hidden");
  return {
    pending: posts.filter((p) => p.status === "pending").length,
    notes: shown.filter((p) => p.kind === "note").length,
    songs: shown.filter((p) => p.kind === "song").length,
    photos: shown.filter((p) => p.kind === "photo").length,
  };
}

/** Song requests for a DJ or band: one row per distinct song, most requested first. Hidden requests are left out. */
export function songsCsv(posts: { kind: string; status: string; body: string; artist: string; name: string }[]): string {
  const songs = new Map<string, { title: string; artist: string; names: string[] }>();
  for (const p of posts) {
    if (p.kind !== "song" || p.status === "hidden") continue;
    const key = `${p.body.trim().toLowerCase()}|${p.artist.trim().toLowerCase()}`;
    const entry = songs.get(key) ?? { title: p.body.trim(), artist: p.artist.trim(), names: [] };
    entry.names.push(p.name);
    songs.set(key, entry);
  }
  const rows = [...songs.values()].sort((a, b) => b.names.length - a.names.length || a.title.localeCompare(b.title));
  return toCsv([["Song", "Artist", "Requests", "Requested by"], ...rows.map((s) => [s.title, s.artist, s.names.length, s.names.join("; ")])]);
}

const checklist: [string, string, number][] = [
  ["Set a budget together", "Budget", 365],
  ["Draft the guest list", "Guests", 350],
  ["Choose the ceremony and reception venues", "Venue", 330],
  ["Book the officiant and check legal requirements", "Ceremony", 300],
  ["Book photography and video", "Vendors", 270],
  ["Arrange accommodation blocks", "Travel", 260],
  ["Send save-the-dates", "Guests", 240],
  ["Choose wedding outfits", "Attire", 210],
  ["Book caterer and music", "Vendors", 180],
  ["Choose flowers and decor", "Vendors", 150],
  ["Arrange guest transport", "Travel", 120],
  ["Finalise menu and dietary options", "Reception", 100],
  ["Publish website and send invitations", "Guests", 90],
  ["Order rings", "Ceremony", 75],
  ["Schedule final fittings", "Attire", 45],
  ["Follow up outstanding RSVPs", "Guests", 30],
  ["Confirm numbers and seating", "Reception", 21],
  ["Write vows and speeches", "Ceremony", 14],
  ["Share the run sheet with vendors", "Vendors", 10],
  ["Check balances and prepare tips", "Budget", 7],
  ["Pack rings and documents", "Ceremony", 1],
  ["Send thank-you notes", "Guests", -21],
];

export function starterTasks(date: string | null) {
  return checklist.map(([title, category, days]) => ({
    title, category, starter_key: title, kind: "task",
    due_date: date ? todayIso(new Date(Date.parse(date) - days * 86400000)) : null,
  }));
}

export function isQuoteReference(value: string): boolean {
  return value.length <= 2000 && !/[\s\\]/.test(value) &&
    /^https:\/\/[^/?#@:]+(:\d{1,5})?([/?#]|$)/i.test(value) && isSafeLink(value);
}

type Quote = {
  vendor_id: string;
  name: string;
  selected: boolean;
  status: string;
  expires_on: string | null;
  price_cents: number;
};

export type VendorComparison<T extends Quote> = {
  options: { quote: T; expired: boolean; current: boolean }[];
  lowest: number | null;
  selected: T | null;
};

/** Compare packages within each vendor. Expiry never silently changes a couple's selection. */
export function compareVendorQuotes<T extends Quote>(quotes: T[], today: string) {
  const vendors = new Map<string, VendorComparison<T>>();
  let selectedTotal = 0;
  let selectedCount = 0;
  for (const quote of quotes) {
    if (!vendors.has(quote.vendor_id)) {
      vendors.set(quote.vendor_id, { options: [], lowest: null, selected: null });
    }
    const vendor = vendors.get(quote.vendor_id)!;
    const expired = !!quote.expires_on && quote.expires_on < today;
    const current = !expired && quote.status !== "Declined";
    vendor.options.push({ quote, expired, current });
    if (current && (vendor.lowest === null || quote.price_cents < vendor.lowest)) {
      vendor.lowest = quote.price_cents;
    }
    if (quote.selected) {
      vendor.selected = quote;
      selectedTotal += quote.price_cents;
      selectedCount++;
    }
  }
  for (const vendor of vendors.values()) {
    vendor.options.sort((a, b) =>
      Number(b.current) - Number(a.current) ||
      a.quote.price_cents - b.quote.price_cents ||
      a.quote.name.localeCompare(b.quote.name)
    );
  }
  return { vendors, selectedTotal, selectedCount };
}

type Expense = { id: string; estimate_cents: number | null; actual_cents: number | null };
type Payment = { expense_id: string; amount_cents: number };

export function budgetSummary(expenses: Expense[], payments: Payment[]) {
  const paidByExpense = new Map<string, number>();
  for (const payment of payments) {
    const previous = paidByExpense.get(payment.expense_id) ?? 0;
    paidByExpense.set(payment.expense_id, previous + payment.amount_cents);
  }
  let projected = 0;
  let paid = 0;
  let outstanding = 0;
  for (const expense of expenses) {
    const cost = expense.actual_cents ?? expense.estimate_cents ?? 0;
    const received = paidByExpense.get(expense.id) ?? 0;
    projected += cost;
    paid += received;
    // A credit with one supplier cannot settle another supplier's outstanding balance.
    outstanding += Math.max(0, cost - received);
  }
  return { paidByExpense, projected, paid, outstanding };
}

type DatedPlan = Expense & {
  kind: string;
  title: string;
  due_date: string | null;
  done: boolean;
  vendor_status: string;
  starts_at: string | null;
  location: string;
};

export function planBalance(plan: Expense, paid: Map<string, number>) {
  return (plan.actual_cents ?? plan.estimate_cents ?? 0) - (paid.get(plan.id) ?? 0);
}

/** Calendar and dashboard use the same open items. Times float in the venue's local day. */
export function plannerDates(plans: DatedPlan[], paid: Map<string, number>, weddingDate: string | null) {
  return plans.flatMap((plan) => {
    const timeline = plan.kind === "timeline";
    const date = timeline ? weddingDate : plan.due_date;
    if (!date || (timeline && !plan.starts_at)) return [];
    if (plan.kind === "task" && plan.done) return [];
    if (plan.kind === "vendor" && plan.vendor_status === "Declined") return [];
    const balance = plan.kind === "expense" ? planBalance(plan, paid) : null;
    if (balance !== null && balance <= 0) return [];
    const label = plan.kind === "vendor" ? "Follow up" : plan.kind === "expense" ? "Payment due" : "Task";
    return [{
      id: plan.id,
      kind: plan.kind,
      date,
      time: timeline ? plan.starts_at : null,
      title: timeline ? plan.title : label + " — " + plan.title,
      location: timeline ? plan.location : "",
      balance,
    }];
  }).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? "").localeCompare(b.time ?? "") || a.title.localeCompare(b.title));
}

/** Export only titles, dates and venues. Billing details and internal notes stay in Planner. */
export function plannerCalendar(entries: ReturnType<typeof plannerDates>, now = new Date()) {
  const stamp = calendarStamp(now.toISOString()) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Nupitals//Planner//EN"];
  for (const entry of entries) {
    const date = entry.date.replaceAll("-", "");
    const start = entry.time
      ? "DTSTART:" + date + "T" + entry.time.slice(0, 8).replaceAll(":", "").padEnd(6, "0")
      : "DTSTART;VALUE=DATE:" + date;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + entry.id + "@planner.nupitals.com",
      "DTSTAMP:" + stamp,
      start,
      "SUMMARY:" + icsText(entry.title),
      ...(entry.location ? ["LOCATION:" + icsText(entry.location)] : []),
      "CLASS:PRIVATE",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  const encoder = new TextEncoder();
  return lines.map((line) => foldCalendarLine(line, encoder)).join("\r\n") + "\r\n";
}
