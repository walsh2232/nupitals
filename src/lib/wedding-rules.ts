// Pure rules shared by the dashboard, the public site and server code. Covered by src/test/wedding-rules.test.ts.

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

export function todayIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function normalizeName(value: string): string {
  return stripAccents(value).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Search organizer lists without changing the stricter guest RSVP name lookup. */
export function matchesSearch(value: string, query: string): boolean {
  const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
  return fold(value).includes(fold(query));
}

/** Keep the first spelling of each label or meal option. */
export function parseUniqueOptions(value: string): string[] {
  const options = new Map<string, string>();
  for (const item of value.split(",")) {
    const label = item.trim();
    const key = label.toLowerCase();
    if (label && !options.has(key)) options.set(key, label);
  }
  return [...options.values()];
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

/** Summarize replies against current invitations, including guests added after a reply. */
export function summarizeRsvp(
  guests: { id: string; household_id: string; dietary: string }[],
  events: InviteEvent[],
  invites: Parameters<typeof isInvited>[2],
  responses: ResponseRow[],
) {
  const repliesByEvent = new Map<string, Map<string, ResponseRow>>();
  for (const response of responses) {
    const replies = repliesByEvent.get(response.event_id) ?? new Map<string, ResponseRow>();
    replies.set(response.guest_id, response);
    repliesByEvent.set(response.event_id, replies);
  }
  const invitedHouseholds = new Set<string>();
  const outstandingByHousehold = new Map<string, number>();
  const dietaryGuestIds = new Set<string>();
  for (const guest of guests) {
    for (const event of events) {
      if (!isInvited(event, guest.id, invites)) continue;
      invitedHouseholds.add(guest.household_id);
      const reply = repliesByEvent.get(event.id)?.get(guest.id);
      if (!reply) outstandingByHousehold.set(guest.household_id, (outstandingByHousehold.get(guest.household_id) ?? 0) + 1);
      if (reply?.response === "attending" && guest.dietary.trim()) dietaryGuestIds.add(guest.id);
    }
  }
  return { invitedHouseholds, waitingHouseholds: new Set(outstandingByHousehold.keys()), outstandingByHousehold, dietaryGuestIds };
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

/**
 * Headline totals count each invited guest once. A guest is attending after any
 * yes, awaiting if they still owe a reply, and declined after declining every invitation.
 */
export function computeTotals(
  guestIds: string[],
  events: InviteEvent[],
  invites: { event_id: string; guest_id: string }[],
  responses: ResponseRow[],
): Totals {
  const byGuest = new Map<string, ResponseRow[]>();
  for (const r of responses) {
    const list = byGuest.get(r.guest_id) ?? [];
    list.push(r);
    byGuest.set(r.guest_id, list);
  }
  const invited = new Set<string>();
  const attending = new Set<string>();
  const outstanding = new Set<string>();
  const byEvent = events.map((event): EventTotals => {
    const invitedIds = guestIds.filter((id) => isInvited(event, id, invites));
    const meals: Record<string, number> = {};
    let yes = 0;
    let no = 0;
    for (const id of invitedIds) {
      invited.add(id);
      const row = (byGuest.get(id) ?? []).find((r) => r.event_id === event.id);
      if (!row) {
        outstanding.add(id);
        continue;
      }
      if (row.response === "attending") {
        attending.add(id);
        yes += 1;
        if (row.meal_choice) meals[row.meal_choice] = (meals[row.meal_choice] ?? 0) + 1;
      } else no += 1;
    }
    return { eventId: event.id, invited: invitedIds.length, attending: yes, declined: no, awaiting: invitedIds.length - yes - no, meals };
  });
  const awaiting = [...outstanding].filter((id) => !attending.has(id)).length;
  return { invited: invited.size, attending: attending.size, declined: invited.size - attending.size - awaiting, awaiting, byEvent };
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
  tags: string[];
}

const HEADER_ALIASES: Record<string, string[]> = {
  first: ["first name", "firstname", "first", "given name"],
  last: ["last name", "lastname", "last", "surname", "family name"],
  name: ["name", "full name", "guest", "guest name"],
  email: ["email", "e-mail", "email address"],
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
    if (!firstName && !lastName) continue;
    const email = at(row, "email");
    const fullName = `${firstName} ${lastName}`.trim();
    out.push({
      firstName,
      lastName,
      email: email || null,
      household: at(row, "household") || fullName,
      tags: at(row, "tags")
        .split(/[;|]/)
        .map((t) => t.trim())
        .filter(Boolean),
    });
  }
  return out;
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

/** Which households a message goes to: everyone, a label, or those who have not replied. */
export function selectAudience(
  audience: string,
  households: { id: string; responded_at: string | null }[],
  guests: { household_id: string; tags: string[] }[],
): string[] {
  if (audience === "pending") return households.filter((h) => !h.responded_at).map((h) => h.id);
  if (audience.startsWith("tag:")) {
    const tag = audience.slice(4).toLowerCase();
    const ids = new Set(guests.filter((g) => g.tags.some((t) => t.toLowerCase() === tag)).map((g) => g.household_id));
    return households.filter((h) => ids.has(h.id)).map((h) => h.id);
  }
  return households.map((h) => h.id);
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

// ---- Plans ----

/** The design guests see: a Premium design falls back to the first free one without Premium. */
export function effectiveTheme(themeId: string, premium: boolean, themes: { id: string; premium?: true }[]): string {
  const theme = themes.find((t) => t.id === themeId);
  if (!theme) return themes.find((t) => !t.premium)?.id ?? themeId;
  if (theme.premium && !premium) return themes.find((t) => !t.premium)?.id ?? themeId;
  return theme.id;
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

/** Calendar links for an event with a set time. Events are assumed to last two hours. */
export function eventCalendar(event: CalendarEvent, title: string): { google: string; ics: string; filename: string } | null {
  if (!event.startsAt) return null;
  const start = calendarStamp(event.startsAt);
  const end = calendarStamp(event.startsAt, 2);
  if (!start || !end) return null;
  const place = [event.venue, event.address].filter(Boolean).join(", ");
  const summary = `${event.name} — ${title}`;
  const google = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: summary, dates: `${start}/${end}`, location: place, details: event.description }).toString()}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Everly//Wedding//EN",
    "BEGIN:VEVENT",
    `UID:${event.id}@everly`,
    `DTSTAMP:${start}Z`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${icsText(summary)}`,
    ...(place ? [`LOCATION:${icsText(place)}`] : []),
    ...(event.description ? [`DESCRIPTION:${icsText(event.description)}`] : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const filename = `${event.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "event"}.ics`;
  const encoder = new TextEncoder();
  const ics = lines.map((line) => foldCalendarLine(line, encoder)).join("\r\n") + "\r\n";
  return { google, ics: `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`, filename };
}

export function directionsUrl(venue: string, address: string): string | null {
  const place = [venue.trim(), address.trim()].filter(Boolean).join(", ");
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

export interface SeatingSummary {
  tables: { tableId: string; guestIds: string[]; capacity: number; free: number; over: boolean }[];
  /** Guests still to seat: everyone not seated who has not declined. */
  unseated: string[];
  seated: number;
}

export function seatingSummary(
  tables: { id: string; capacity: number }[],
  assignments: { table_id: string; guest_id: string }[],
  guestIds: string[],
  declined: string[],
): SeatingSummary {
  const known = new Set(guestIds);
  const tableIds = new Set(tables.map((t) => t.id));
  const valid = assignments.filter((a) => known.has(a.guest_id) && tableIds.has(a.table_id));
  const seatedIds = new Set(valid.map((a) => a.guest_id));
  const out = new Set(declined);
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
  declined: string[],
): { table_id: string; guest_id: string }[] {
  const summary = seatingSummary(tables, assignments, guests.map((g) => g.id), declined);
  const free = new Map(summary.tables.map((t) => [t.tableId, t.free]));
  const waiting = new Set(summary.unseated);
  const groups = new Map<string, string[]>();
  for (const g of guests) {
    if (!waiting.has(g.id)) continue;
    groups.set(g.household_id, [...(groups.get(g.household_id) ?? []), g.id]);
  }
  const out: { table_id: string; guest_id: string }[] = [];
  const place = (tableId: string, guestId: string) => {
    out.push({ table_id: tableId, guest_id: guestId });
    free.set(tableId, (free.get(tableId) ?? 0) - 1);
  };
  for (const ids of groups.values()) {
    const together = tables.find((t) => (free.get(t.id) ?? 0) >= ids.length);
    for (const id of ids) {
      const table = together ?? tables.find((t) => (free.get(t.id) ?? 0) > 0);
      if (table) place(table.id, id);
    }
  }
  return out;
}
