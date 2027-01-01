import { describe, expect, it } from "vitest";

import {
  compareVendorQuotes,
  isQuoteReference,
  formatMoney,
  giftSummary,
  giftsCsv,
  isSafeLink,
  parseMoney,
  registryProgress,
  computeTotals,
  findHouseholdIdsByName,
  householdEmailReadiness,
  isInvited,
  isRsvpOpen,
  isValidSlug,
  mapGuestCsv,
  reviewGuestImport,
  selectAudience,
  suggestSlug,
  toCsv,
} from "@/lib/wedding-rules";

describe("vendor quote comparison", () => {
  const base = {
    vendor_id: "florist", name: "Bouquets", price_cents: 25050, status: "Shortlisted",
    expires_on: "2027-04-20", selected: true,
  };

  it("compares current alternatives per vendor and totals only selections, including zero", () => {
    const quotes = [
      { ...base, name: "Expired", price_cents: 100, expires_on: "2027-04-19", selected: false },
      { ...base, name: "Declined", price_cents: 0, status: "Declined", selected: false },
      base,
      { ...base, name: "Simple", price_cents: 19000, selected: false },
      { ...base, vendor_id: "cake", price_cents: 0, expires_on: null },
      { ...base, vendor_id: "music", price_cents: 80010 },
    ];
    const result = compareVendorQuotes(quotes, "2027-04-20");
    expect(result.selectedCount).toBe(3);
    expect(result.selectedTotal).toBe(105060);
    expect(result.vendors.get("cake")?.lowest).toBe(0);
    const florist = result.vendors.get("florist");
    expect(florist?.lowest).toBe(19000);
    expect(florist?.options.map(({ quote }) => quote.name)).toEqual([
      "Simple", "Bouquets", "Declined", "Expired",
    ]);
    expect(florist?.options[1]?.current).toBe(true);
  });

  it("keeps expired selections visible, reflects price changes and never assumes a fallback", () => {
    const edited = { ...base, price_cents: 34001 };
    const result = compareVendorQuotes([edited], "2027-04-21");
    expect(result.selectedTotal).toBe(34001);
    expect(result.vendors.get("florist")?.lowest).toBeNull();
    expect(result.vendors.get("florist")?.selected).toEqual(edited);
    expect(compareVendorQuotes([{ ...base, selected: false }], "2027-04-21").selectedTotal).toBe(0);
    expect(compareVendorQuotes([], "2027-04-21").selectedCount).toBe(0);
  });

  it("requires credential-free HTTPS references before saving or rendering", () => {
    expect(isQuoteReference("https://quotes.example:443/files/Q1?email=a@b.test")).toBe(true);
    for (const link of ["https://", "http://quotes.example", "javascript:alert(1)", "//example.org",
      "https://user@example.org", "https://user:pass@example.org", "https://@example.org",
      "https://bad host", "https:///a", "https://a\\b", "https://a/" + "b".repeat(2000)]) {
      expect(isQuoteReference(link)).toBe(false);
    }
  });
});

describe("CSV exports", () => {
  it("neutralizes spreadsheet formulas while retaining numeric values", () => {
    expect(toCsv([["=1+1", "  @SUM(A1)", "-1", -1, "Jane, Doe"]])).toBe("'=1+1,'  @SUM(A1),'-1,-1,\"Jane, Doe\"");
  });
});

describe("web address", () => {
  it("suggests first names joined by -and-", () => {
    expect(suggestSlug("Emma Stone", "Noah")).toBe("emma-and-noah");
    expect(suggestSlug("Zoë", "José")).toBe("zoe-and-jose");
  });
  it("accepts only lowercase letters, digits and single hyphens, 3-50 long", () => {
    expect(isValidSlug("emma-and-noah")).toBe(true);
    expect(isValidSlug("ab")).toBe(false);
    expect(isValidSlug("Emma-Noah")).toBe(false);
    expect(isValidSlug("emma--noah")).toBe(false);
    expect(isValidSlug("-emma")).toBe(false);
    expect(isValidSlug("emma noah")).toBe(false);
    expect(isValidSlug("a".repeat(51))).toBe(false);
    expect(isValidSlug("admin")).toBe(false);
  });
});

describe("RSVP deadline", () => {
  it("stays open through the deadline day and closes after", () => {
    expect(isRsvpOpen("2027-05-01", "2027-04-30")).toBe(true);
    expect(isRsvpOpen("2027-05-01", "2027-05-01")).toBe(true);
    expect(isRsvpOpen("2027-05-01", "2027-05-02")).toBe(false);
  });
  it("is always open without a deadline", () => {
    expect(isRsvpOpen(null, "2030-01-01")).toBe(true);
  });
});

describe("guest lookup by name", () => {
  const guests = [
    { household_id: "h1", first_name: "Anna", last_name: "Müller" },
    { household_id: "h1", first_name: "Ben", last_name: "Müller" },
    { household_id: "h2", first_name: "Anna", last_name: "Smith" },
    { household_id: "h3", first_name: "", last_name: "" },
  ];
  it("returns only the household of the exact full name", () => {
    expect(findHouseholdIdsByName(guests, "  anna MULLER ")).toEqual(["h1"]);
    expect(findHouseholdIdsByName(guests, "Anna Smith")).toEqual(["h2"]);
  });
  it("never matches a first name alone, a partial name or an empty query", () => {
    expect(findHouseholdIdsByName(guests, "Anna")).toEqual([]);
    expect(findHouseholdIdsByName(guests, "Anna Mül")).toEqual([]);
    expect(findHouseholdIdsByName(guests, "")).toEqual([]);
    expect(findHouseholdIdsByName(guests, " ")).toEqual([]);
  });
});

describe("invitations and totals", () => {
  const events = [
    { id: "ceremony", invite_all: true },
    { id: "dinner", invite_all: false },
  ];
  const invites = [{ event_id: "dinner", guest_id: "g1" }];
  it("invites everyone to open events and only picked guests to the others", () => {
    expect(isInvited(events[0]!, "g2", invites)).toBe(true);
    expect(isInvited(events[1]!, "g1", invites)).toBe(true);
    expect(isInvited(events[1]!, "g2", invites)).toBe(false);
  });
  it("counts each guest once and tallies meals per event", () => {
    const totals = computeTotals(["g1", "g2", "g3", "g4"], events, invites, [
      { event_id: "ceremony", guest_id: "g1", response: "attending", meal_choice: "Fish" },
      { event_id: "dinner", guest_id: "g1", response: "declined", meal_choice: null },
      { event_id: "ceremony", guest_id: "g2", response: "attending", meal_choice: "Fish" },
      { event_id: "ceremony", guest_id: "g3", response: "declined", meal_choice: null },
    ]);
    expect(totals).toMatchObject({ invited: 4, attending: 2, declined: 1, awaiting: 1 });
    expect(totals.byEvent[0]).toMatchObject({ invited: 4, attending: 2, declined: 1, awaiting: 1, meals: { Fish: 2 } });
    expect(totals.byEvent[1]).toMatchObject({ invited: 1, attending: 0, declined: 1, awaiting: 0 });
  });
});

describe("guest spreadsheet import", () => {
  it("flags repeated names and emails without merging guests or numbered households", () => {
    const guests = mapGuestCsv([
      "Name,Email,Household,Household number,Plus-one",
      "Renée Tan,shared@example.com,Tan,1,",
      "李明,,Tan,2,",
      "Lee,SHARED@example.com,Tan,1,",
      "李明,,Tan,2,",
      ",,Tan,2,yes",
    ].join("\n"));
    const { groups, warnings } = reviewGuestImport(guests, [
      { first_name: "Renee", last_name: "TAN", email: null },
    ]);
    expect(groups).toEqual([[guests[0], guests[2]], [guests[1], guests[3], guests[4]]]);
    expect(warnings).toEqual([
      expect.stringContaining("Renée Tan"),
      expect.stringContaining("SHARED@example.com"),
      expect.stringContaining("李明"),
    ]);
  });

  it("warns about existing addresses and ignores empty fields on unnamed plus-ones", () => {
    const rows = mapGuestCsv("Name,Email,Household,Plus-one\nLee,hi@example.com,Family,\n,,Family,yes\n,,Family,yes");
    expect(reviewGuestImport(rows, [{ first_name: "Ann", last_name: "", email: " HI@example.com " }]).warnings)
      .toEqual([expect.stringContaining("hi@example.com")]);
  });

  it("maps first/last name columns, groups households and splits labels", () => {
    const csv = 'First Name,Last Name,Email,Household,Tags\nAnna,Müller,anna@example.com,The Müllers,family;bride\nBen,Müller,,The Müllers,family\n"Smith, Jr.",Cole,,,';
    expect(mapGuestCsv(csv)).toEqual([
      { firstName: "Anna", lastName: "Müller", email: "anna@example.com", household: "The Müllers", householdKey: "group:The Müllers", tags: ["family", "bride"] },
      { firstName: "Ben", lastName: "Müller", email: null, household: "The Müllers", householdKey: "group:The Müllers", tags: ["family"] },
      { firstName: "Smith, Jr.", lastName: "Cole", email: null, household: "Smith, Jr. Cole", householdKey: "row:2", tags: [] },
    ]);
  });
  it("splits a single Name column and skips blank rows", () => {
    expect(mapGuestCsv("Name,Email\nMaria de la Cruz,m@example.com\n,\n")).toEqual([
      { firstName: "Maria", lastName: "de la Cruz", email: "m@example.com", household: "Maria de la Cruz", householdKey: "row:0", tags: [] },
    ]);
  });
});

describe("message audience", () => {
  const households = [
    { id: "h1", responded_at: "2027-01-01" },
    { id: "h2", responded_at: null },
  ];
  const guests = [
    { household_id: "h1", tags: ["Family"] },
    { household_id: "h2", tags: ["friends"] },
  ];
  it("selects everyone, a label, or those who have not replied", () => {
    expect(selectAudience("all", households, guests)).toEqual(["h1", "h2"]);
    expect(selectAudience("tag:family", households, guests)).toEqual(["h1"]);
    expect(selectAudience("pending", households, guests)).toEqual(["h2"]);
  });
});

describe("household email readiness", () => {
  const guest = (household_id: string, id: string, email: string | null, created_at = "2027-01-01T00:00:00Z") =>
    ({ household_id, id, email, created_at });
  const households = ["a", "b", "c", "d"].map((id) => ({ id }));

  it("uses the first non-null, non-empty email by creation time and id, without falling back", () => {
    const guests = [
      guest("a", "z", "later@example.com", "2027-01-02T00:00:00Z"),
      guest("a", "a", "", "2026-01-01T00:00:00Z"),
      guest("a", "b", null, "2026-01-01T00:00:00Z"),
      guest("a", "d", "valid@example.com", "2027-01-01T00:00:00.000002Z"),
      guest("a", "c", "bad", "2027-01-01T00:00:00.000001Z"),
      guest("b", "b", "valid@example.org"),
      guest("b", "a", " ", "2027-01-01T00:00:00Z"),
    ];
    expect(householdEmailReadiness(["a", "b", "c", "d", "a"], households, guests))
      .toEqual({ missing: 3, malformed: 1, ambiguous: 0, ready: 0 });
  });

  it("rejects malformed, multiple and injected addresses, including line breaks around an address", () => {
    const invalid = [
      "not-an-email", "a@example.com,b@example.com", "a@example.com; b@example.com",
      "a@example.com\nBcc: b@example.com", "\na@example.com", "a@example.com\r",
      "\ta@example.com", "a@example.com\u2028",
      "a..b@example.com", "a@-example.com", "a@example", `${"a".repeat(65)}@example.com`,
    ];
    for (const email of invalid) {
      expect(householdEmailReadiness(["a"], households, [guest("a", "1", email)]), email)
        .toEqual({ missing: 0, malformed: 1, ambiguous: 0, ready: 0 });
    }
    expect(householdEmailReadiness(["a"], households, [guest("a", "1", " Name+tag@example.co.uk ")]))
      .toEqual({ missing: 0, malformed: 0, ambiguous: 0, ready: 1 });
  });

  it("detects shared addresses in other households, even outside the audience or as a secondary email", () => {
    const guests = [
      guest("a", "1", " Shared@example.com "),
      guest("a", "2", "shared@example.com"),
      guest("b", "3", "different@example.com"),
      guest("b", "4", "SHARED@example.com"),
      guest("c", "5", "unique@example.com"),
      guest("c", "6", "UNIQUE@example.com"),
      guest("other-wedding", "7", "unique@example.com"),
    ];
    expect(householdEmailReadiness(["a", "c"], households, guests))
      .toEqual({ missing: 0, malformed: 0, ambiguous: 1, ready: 1 });
    expect(householdEmailReadiness(["b"], households, guests))
      .toEqual({ missing: 0, malformed: 0, ambiguous: 0, ready: 1 });
    expect(householdEmailReadiness([], households, guests))
      .toEqual({ missing: 0, malformed: 0, ambiguous: 0, ready: 0 });
  });
});

describe("complete household reply", () => {
  it("needs a reply from every invited guest at every event, no duplicates or foreign guests", async () => {
    const { hasCompleteRsvp } = await import("@/lib/wedding-rules");
    const events = [{ id: "ceremony", guestIds: ["g1", "g2"] }, { id: "dinner", guestIds: ["g1"] }];
    const replies = [{ eventId: "ceremony", guestId: "g1" }, { eventId: "ceremony", guestId: "g2" }, { eventId: "dinner", guestId: "g1" }];
    expect(hasCompleteRsvp(events, replies)).toBe(true);
    expect(hasCompleteRsvp(events, replies.slice(0, 2))).toBe(false);
    expect(hasCompleteRsvp(events, [])).toBe(false);
    expect(hasCompleteRsvp(events, [...replies, replies[0]!])).toBe(false);
    expect(hasCompleteRsvp(events, [...replies.slice(0, 2), { eventId: "dinner", guestId: "g3" }])).toBe(false);
  });
});

describe("wedding photos", () => {
  it("signs only files inside that wedding's folder, not another wedding's", async () => {
    const { isWeddingPhotoPath } = await import("@/lib/wedding-rules");
    expect(isWeddingPhotoPath("w1", "w1/photo.jpg")).toBe(true);
    expect(isWeddingPhotoPath("w1", "w2/photo.jpg")).toBe(false);
    expect(isWeddingPhotoPath("w1", "w1/../w2/photo.jpg")).toBe(false);
    expect(isWeddingPhotoPath("w1", "w1/")).toBe(false);
    expect(isWeddingPhotoPath("w1", "w1/..")).toBe(false);
  });
});

import { calendarStamp, declinedGuestIds, eventCalendar, itineraryCalendar, seatingGuestIds, seatingSummary } from "@/lib/wedding-rules";

describe("calendar and seating", () => {
  it("exports one private calendar for timed events, preserving wall time and event IDs", () => {
    const dinner = {
      id: "dinner",
      name: "Dinner",
      startsAt: "2027-06-12T23:00:00+00:00",
      venue: "Garden",
      address: "High St",
      description: "Dinner\nBEGIN:VEVENT",
    };
    const brunch = { ...dinner, id: "brunch", name: "Brunch", startsAt: "2027-06-13T10:30:00Z" };
    const pending = { ...dinner, id: "walk", name: "Walk", startsAt: null };
    const calendar = itineraryCalendar(
      [dinner, pending, brunch],
      "Ana & Ben",
      new Date("2027-01-01T01:02:03Z"),
    );
    expect(calendar.count).toBe(2);
    const text = decodeURIComponent(calendar.ics!.split(",")[1]!);
    expect(text.match(/^BEGIN:VCALENDAR/gm)).toHaveLength(1);
    expect(text.match(/^BEGIN:VEVENT/gm)).toHaveLength(2);
    expect(text.match(/^CLASS:PRIVATE/gm)).toHaveLength(2);
    expect(text).toContain("UID:dinner@everly\r\nDTSTAMP:20270101T010203Z");
    expect(text).toContain("DTSTART:20270612T230000\r\nDTEND:20270613T010000");
    expect(text).toContain("SUMMARY:Brunch — Ana & Ben");
    expect(text).not.toContain("Walk");
    expect(itineraryCalendar([pending, { ...brunch, startsAt: "bad" }], "Ana & Ben")).toEqual({
      ics: null,
      count: 0,
    });
  });

  it("keeps the venue's clock time in calendar links", () => {
    expect(calendarStamp("2027-06-12T16:30:00Z")).toBe("20270612T163000");
    expect(calendarStamp("2027-06-12T23:00:00Z", 2)).toBe("20270613T010000");
    const cal = eventCalendar({ id: "e1", name: "Ceremony", startsAt: "2027-06-12T16:30:00Z", venue: "Olive Grove", address: "1 Vine Rd, Sonoma", description: "Dress: formal; no heels" }, "Emma & Noah");
    expect(cal?.filename).toBe("ceremony.ics");
    expect(cal?.google).toContain("dates=20270612T163000%2F20270612T183000");
    const ics = decodeURIComponent(cal?.ics.split(",").slice(1).join(",") ?? "");
    expect(ics).toContain("DTSTART:20270612T163000\r\n");
    expect(ics).toContain("LOCATION:Olive Grove\\, 1 Vine Rd\\, Sonoma");
    expect(ics).toContain("DESCRIPTION:Dress: formal\\; no heels");
    expect(eventCalendar({ id: "e2", name: "Brunch", startsAt: null, venue: "", address: "", description: "" }, "Emma & Noah")).toBeNull();
  });

  it("folds UTF-8 calendar lines without splitting names, emoji or line breaks", () => {
    const venue = "Téa & Émilie 🌿 ".repeat(10).trim();
    const text = "Bienvenue 🌿 ".repeat(12);
    const cal = eventCalendar({
      id: "e1", name: "Ceremony", startsAt: "2027-06-12T16:30:00Z",
      venue, address: "", description: `${text}\rFirst\r\nSecond\nThird`,
    }, "Emma & Noah")!;
    const ics = decodeURIComponent(cal.ics.split(",")[1]!);
    const unfolded = ics.replace(/\r\n /g, "");
    const encoder = new TextEncoder();
    expect(ics).toContain("\r\n ");
    expect(ics.split("\r\n").every((line) => encoder.encode(line).length <= 75)).toBe(true);
    expect(unfolded).toContain(`LOCATION:${venue}\r\n`);
    expect(unfolded).toContain(`DESCRIPTION:${text}\\nFirst\\nSecond\\nThird\r\n`);
    expect(unfolded).toContain("UID:e1@everly\r\n");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("leaves declined guests out of the seating chart and flags full tables", () => {
    const responses = [
      { guest_id: "a", response: "attending" },
      { guest_id: "b", response: "declined" },
      { guest_id: "c", response: "declined" },
      { guest_id: "c", response: "attending" },
    ];
    const declined = declinedGuestIds(["a", "b", "c", "d"], responses);
    expect(declined).toEqual(["b"]);
    const summary = seatingSummary(
      [{ id: "t1", capacity: 1 }, { id: "t2", capacity: 4 }],
      [{ table_id: "t1", guest_id: "a" }, { table_id: "t1", guest_id: "c" }, { table_id: "gone", guest_id: "d" }],
      ["a", "b", "c", "d"],
      declined,
    );
    expect(summary.tables[0]).toMatchObject({ guestIds: ["a", "c"], over: true, free: 0 });
    expect(summary.tables[1]).toMatchObject({ guestIds: [], over: false, free: 4 });
    expect(summary.unseated).toEqual(["d"]);
    expect(summary.seated).toBe(2);
  });
});

import { autoSeat, seatingEligibility, seatingPreview } from "@/lib/wedding-rules";

describe("automatic seating", () => {
  it("previews split households, callers can leave a whole family waiting instead", () => {
    const guests = ["a", "b", "c"].map((id) => ({ id, household_id: "Family" }));
    const tables = [
      { id: "1", name: "Garden", capacity: 2 },
      { id: "2", name: "Lawn", capacity: 1 },
    ];
    const plan = seatingPreview(tables, [], guests, [], false);
    expect(plan.additions.map((table) => table.added)).toEqual([["a", "b"], ["c"]]);
    expect(plan.splitHouseholds).toEqual(["Family"]);
    expect(plan.remaining).toEqual([]);
    expect(seatingPreview(tables, [], guests, [], true)).toMatchObject({
      placements: [],
      splitHouseholds: [],
      remaining: ["a", "b", "c"],
    });
  });

  it("keeps a partially seated household together when their table has room", () => {
    const guests = ["a", "b", "c"].map((id) => ({ id, household_id: "Family" }));
    const tables = [
      { id: "1", name: "Garden", capacity: 3 },
      { id: "2", name: "Lawn", capacity: 3 },
    ];
    const seats = [{ table_id: "2", guest_id: "a" }];
    const plan = seatingPreview(tables, seats, guests, [], true);
    expect(plan.additions).toMatchObject([
      { name: "Lawn", guestIds: ["a", "b", "c"], added: ["b", "c"] },
    ]);
    expect(plan.placements.map((seat) => seat.guest_id)).toEqual(["b", "c"]);
    tables[1]!.capacity = 1;
    expect(seatingPreview(tables, seats, guests, [], true).remaining).toEqual(["b", "c"]);
    expect(seatingPreview(tables, seats, guests, [], false).splitHouseholds).toEqual(["Family"]);
  });

  it("keeps a withdrawn guest's occupied seat visible and unavailable until released", () => {
    const guests = ["withdrawn", "invited"].map((id) => ({ id, household_id: id }));
    const ids = guests.map((guest) => guest.id);
    const tables = [{ id: "table", capacity: 1 }];
    const seats = [{ table_id: "table", guest_id: "withdrawn" }];
    const { excluded } = seatingEligibility(
      ids,
      [{ id: "dinner", invite_all: false }],
      [{ event_id: "dinner", guest_id: "invited" }],
      [{ event_id: "dinner", guest_id: "withdrawn", response: "declined", meal_choice: null }],
    );
    const summary = seatingSummary(tables, seats, ids, excluded);
    expect(summary.tables[0]).toMatchObject({ guestIds: ["withdrawn"], free: 0 });
    expect(summary.unseated).toEqual(["invited"]);
    expect(autoSeat(tables, seats, guests, excluded)).toEqual([]);
    expect(autoSeat(tables, [], guests, excluded)).toEqual([
      { table_id: "table", guest_id: "invited" },
    ]);
  });

  it("keeps a guest eligible only while they have a current invitation after events are added", () => {
    const guests = ["withdrawn", "pending", "confirmed"];
    const dinner = { id: "dinner", invite_all: false };
    const lunch = { id: "lunch", invite_all: false };
    const invites = [
      { event_id: "removed", guest_id: "withdrawn" },
      { event_id: "dinner", guest_id: "pending" },
      { event_id: "lunch", guest_id: "confirmed" },
    ];
    expect(seatingGuestIds(guests, [dinner, lunch], invites)).toEqual(["pending", "confirmed"]);
    expect(seatingGuestIds(guests, [], invites)).toEqual(guests);
    expect(seatingGuestIds(guests, [{ ...dinner, invite_all: true }], invites)).toEqual(guests);
  });

  it("keeps households together and never overfills a table", () => {
    const guests = [
      { id: "a1", household_id: "A" },
      { id: "a2", household_id: "A" },
      { id: "a3", household_id: "A" },
      { id: "b1", household_id: "B" },
      { id: "b2", household_id: "B" },
      { id: "c1", household_id: "C" },
      { id: "d1", household_id: "D" },
    ];
    const tables = [{ id: "t1", capacity: 2 }, { id: "t2", capacity: 3 }];
    const placed = autoSeat(tables, [], guests, ["d1"]);
    expect(placed.filter((p) => p.table_id === "t2").map((p) => p.guest_id)).toEqual(["a1", "a2", "a3"]);
    expect(placed.filter((p) => p.table_id === "t1").map((p) => p.guest_id)).toEqual(["b1", "b2"]);
    expect(placed.some((p) => p.guest_id === "c1" || p.guest_id === "d1")).toBe(false);
  });

  it("leaves seated guests where they are", () => {
    const placed = autoSeat([{ id: "t1", capacity: 2 }], [{ table_id: "t1", guest_id: "x" }], [{ id: "x", household_id: "X" }, { id: "y", household_id: "Y" }], []);
    expect(placed).toEqual([{ table_id: "t1", guest_id: "y" }]);
  });
});

import { invitationToken } from "@/lib/wedding-rules";

it("accepts only personal links for the current wedding and origin", () => {
  const origin = "https://nupitals.com";
  const token = "00000000-0000-4000-8000-000000000001";
  const link = origin + "/w/anna/rsvp?t=" + token;
  expect(invitationToken(link, "anna", origin)).toBe(token);
  expect(invitationToken(link, "other", origin)).toBeNull();
  expect(invitationToken(link, "anna", "https://other.example")).toBeNull();
  expect(invitationToken("Anna Muller", "anna", origin)).toBeNull();
});

import { contactQuestions, contactSheet } from "@/lib/wedding-rules";

it("exports one contact row per responding household without unrelated answers", () => {
  const sheet = contactSheet([{ id: "a", name: "A" }, { id: "b", name: "B" }],
    [{ id: "mail", prompt: contactQuestions[0].prompt }, { id: "song", prompt: "Song" }],
    [{ household_id: "a", question_id: "mail", answer: "hello@example.org" },
     { household_id: "b", question_id: "song", answer: "private" }]);
  expect(sheet.count).toBe(1);
  expect(sheet.csv).toContain("hello@example.org");
  expect(sheet.csv).not.toContain("private");
});

it("targets only invited households by event response, even for late additions", () => {
  const households = ["a", "b", "c"].map(id => ({ id, responded_at: "2026-12-01" }));
  const guests = ["a", "a", "b", "c"].map((household_id, i) => ({ id: String(i), household_id, tags: [] }));
  const schedule = {
    events: [{ id: "brunch", invite_all: false }],
    invites: ["0", "1", "2"].map(guest_id => ({ guest_id, event_id: "brunch" })),
    responses: ["0", "1", "3"].map(guest_id => ({ guest_id, event_id: "brunch", response: "attending" })),
  };
  const pick = (value: string) => selectAudience(value, households, guests, schedule);
  expect(pick("invited:brunch")).toEqual(["a", "b"]);
  expect(pick("attending:brunch")).toEqual(["a"]);
  expect(pick("waiting:brunch")).toEqual(["b"]);
  expect(pick("waiting:removed")).toEqual([]);
});

it("restores children and unnamed plus-ones from a guest export", () => {
  const rows = mapGuestCsv("First name,Household,Child,Plus-one\nAlex,Family,yes,\n,Family,,yes");
  expect(rows).toMatchObject([{ firstName: "Alex", isChild: true }, { firstName: "", isPlusOne: true }]);
});

it("separates same-name invitations unless explicitly grouped", () => {
  const guests = mapGuestCsv("Name,Household,Household number\nSam,,\nSam,,\nSam,Family,1\nSam,Family,2\nJo,Family,2");
  expect(new Set(guests.map((g) => g.householdKey)).size).toBe(4);
  expect(guests[3]?.householdKey).toBe(guests[4]?.householdKey);
});

import { showRsvpQuestion } from "@/lib/wedding-rules";

it("asks follow-ups only for the household's current answers", () => {
  const no = { response: "declined" };
  const yes = { response: "attending" };
  expect(showRsvpQuestion("all", [])).toBe(true);
  expect(showRsvpQuestion("attending", [yes, no])).toBe(true);
  expect(showRsvpQuestion("declined", [no, yes])).toBe(false);
  expect(showRsvpQuestion("declined", [no, { response: null }])).toBe(false);
  expect(showRsvpQuestion("declined", [no, no])).toBe(true);
  expect(showRsvpQuestion("declined", [])).toBe(false);
});

describe("registry and gifts", () => {
  it("reads typed amounts into minor units", () => {
    expect(parseMoney("40")).toBe(4000);
    expect(parseMoney(" 1,250.5 ")).toBe(125050);
    expect(parseMoney("19.99")).toBe(1999);
    expect(parseMoney("10,50")).toBe(1050);
    expect(parseMoney("1,250")).toBe(125000);
    expect(parseMoney("1 250,5")).toBe(125050);
    expect(parseMoney(",50")).toBe(50);
    expect(parseMoney(",50", "es")).toBe(50);
    expect(parseMoney(".50")).toBe(50);
    expect(parseMoney(",500")).toBeNull();
    expect(parseMoney("1,,50")).toBeNull();
    for (const bad of ["", "abc", "-5", "1.999", "1e3", "12345678", "1000000.01"]) expect(parseMoney(bad)).toBeNull();
  });

  it("formats money without needless decimals", () => {
    expect(formatMoney(12000, "USD")).toBe("$120");
    expect(formatMoney(1999, "GBP")).toBe("£19.99");
    expect(formatMoney(500, "not-a-currency")).toBe("5 not-a-currency");
  });

  it("accepts only plain https links", () => {
    expect(isSafeLink("https://shop.example/item?id=1")).toBe(true);
    for (const bad of ["https:/shop.example", "https:shop.example", "https:///shop.example", "http://shop.example", "javascript:alert(1)", "//shop.example", "https://user:pw@shop.example", "shop.example"]) expect(isSafeLink(bad)).toBe(false);
  });

  it("counts claimed gifts and never reports more than were wanted", () => {
    const item = { id: "i", kind: "gift", quantity: 4, price_cents: 2000 };
    const gifts = [
      { item_id: "i", quantity: 1, amount_cents: null },
      { item_id: "i", quantity: 2, amount_cents: null },
      { item_id: "other", quantity: 9, amount_cents: null },
      { item_id: null, quantity: 1, amount_cents: 500 },
    ];
    expect(registryProgress(item, gifts)).toEqual({ claimed: 3, remaining: 1, raisedCents: 0, percent: null });
    expect(registryProgress({ ...item, quantity: 2 }, gifts)).toMatchObject({ claimed: 2, remaining: 0 });
  });

  it("totals fund contributions against an optional goal", () => {
    const gifts = [
      { item_id: "f", quantity: 1, amount_cents: 5000 },
      { item_id: "f", quantity: 1, amount_cents: 2500 },
    ];
    expect(registryProgress({ id: "f", kind: "fund", quantity: 1, price_cents: 30000 }, gifts)).toEqual({ claimed: 2, remaining: 1, raisedCents: 7500, percent: 25 });
    expect(registryProgress({ id: "f", kind: "fund", quantity: 1, price_cents: 5000 }, gifts).percent).toBe(100);
    expect(registryProgress({ id: "f", kind: "fund", quantity: 1, price_cents: null }, gifts).percent).toBeNull();
  });

  it("summarises gifts and exports them safely", () => {
    const base = { title: "Honeymoon", kind: "fund", giver_email: "", quantity: 1, message: "", received_at: null, created_at: "2026-05-01T10:00:00Z" };
    const gifts = [
      { ...base, giver_name: "Ana", amount_cents: 5000, thanked_at: "2026-06-01T00:00:00Z", received_at: "2026-05-02T00:00:00Z" },
      { ...base, giver_name: "=cmd()", amount_cents: null, thanked_at: null, kind: "other", title: "Vase" },
    ];
    expect(giftSummary(gifts)).toEqual({ gifts: 2, pledgedCents: 5000, awaitingThanks: 1 });
    const lines = giftsCsv(gifts, "EUR").split("\r\n");
    expect(lines[0]).toBe("From,Email,Gift,Type,Quantity,Amount (EUR),Message,Added,Received,Thanked");
    expect(lines[1]).toBe("Ana,,Honeymoon,Fund,1,50.00,,2026-05-01,Yes,Yes");
    expect(lines[2]).toBe("'=cmd(),,Vase,Other gift,1,,,2026-05-01,No,No");
  });
});

import { budgetSummary, plannerCalendar, plannerDates, starterTasks } from "@/lib/wedding-rules";

it("dates the starter checklist from the wedding day, including follow-ups", () => {
  const list = starterTasks("2028-03-01");
  expect(list.at(-2)?.due_date).toBe("2028-02-29");
  expect(list.at(-1)?.due_date).toBe("2028-03-22");
  expect(new Set(list.map(t=>t.starter_key)).size).toBe(list.length);
  expect(starterTasks(null).every(t=>t.due_date===null)).toBe(true);
});

it("uses agreed costs over estimates and keeps credits separate from other bills", () => {
  const result = budgetSummary([
    {id:"a",estimate_cents:200,actual_cents:150}, {id:"b",estimate_cents:400,actual_cents:null}, {id:"c",estimate_cents:900,actual_cents:0},
  ],[{expense_id:"a",amount_cents:100},{expense_id:"a",amount_cents:80},{expense_id:"b",amount_cents:30}]);
  expect(result).toMatchObject({projected:550,paid:210,outstanding:370});
  expect(result.paidByExpense.get("a")).toBe(180);
});

describe("planning deadlines and private calendar", () => {
  const base = {
    id: "one", kind: "task", title: "Order flowers", due_date: "2028-02-29",
    done: false, vendor_status: "Booked", starts_at: null, location: "",
    estimate_cents: null, actual_cents: null,
  };

  it("keeps dated open items, including partially paid bills and booked vendors", () => {
    const rows = plannerDates([
      base,
      { ...base, id: "done", done: true },
      { ...base, id: "missing", due_date: null },
      { ...base, id: "vendor", kind: "vendor", due_date: "2028-01-11" },
      { ...base, id: "closed", kind: "vendor", vendor_status: "Declined" },
      { ...base, id: "paid", kind: "expense", actual_cents: 200 },
      { ...base, id: "bill", kind: "expense", actual_cents: 300, estimate_cents: 800, due_date: "2028-03-01" },
    ], new Map([["bill", 125], ["paid", 250]]), null);
    expect(rows.map((r) => r.id)).toEqual(["vendor", "one", "bill"]);
    expect(rows[2]?.balance).toBe(175);
    const calendar = plannerCalendar(rows, new Date("2027-10-01T12:30:00Z"));
    expect(calendar).toContain("DTSTART;VALUE=DATE:20280229\r\n");
    expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(calendar).not.toContain("175");
  });

  it("keeps venue-local time, escapes location text and folds long Unicode lines", () => {
    const activity = {
      ...base, kind: "timeline", starts_at: "17:30:00", title: "Cérémonie ".repeat(15),
      location: "Garden, terrace\nRoom; B",
    };
    expect(plannerDates([activity], new Map(), null)).toEqual([]);
    const rows = plannerDates([activity], new Map(), "2028-03-01");
    const calendar = plannerCalendar(rows, new Date("2027-10-01T12:30:00Z"));
    expect(calendar).toContain("DTSTART:20280301T173000\r\n");
    expect(calendar).toContain("DTSTAMP:20271001T123000Z");
    expect(calendar).toContain("LOCATION:Garden\\, terrace\\nRoom\\; B");
    expect(calendar).toContain("CLASS:PRIVATE");
    for (const line of calendar.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

it("accepts Spanish currency grouping with and without a decimal comma", () => {
  expect(parseMoney("1.250,50", "es")).toBe(125050);
  expect(parseMoney("1.250", "es")).toBe(125000);
  expect(parseMoney("1.250.000", "es")).toBeNull();
  expect(parseMoney("1.25,50", "es")).toBeNull();
  expect(parseMoney("1250.50", "es")).toBe(125050);
  expect(parseMoney("1,250.50")).toBe(125050);
  expect(parseMoney("1.250")).toBeNull();
});

it("excludes replies to withdrawn invitations and removed events from the headline count", () => {
  const totals = computeTotals(["a", "b"], [{ id: "dinner", invite_all: false }],
    [{ guest_id: "a", event_id: "dinner" }], [
      { guest_id: "a", event_id: "dinner", response: "attending", meal_choice: "constructor" },
      { guest_id: "b", event_id: "dinner", response: "attending", meal_choice: "fish" },
      { guest_id: "b", event_id: "removed", response: "declined", meal_choice: null },
    ]);
  expect(totals.attending).toBe(1);
  expect(totals.declined).toBe(0);
  expect(totals.byEvent[0]?.meals).toEqual({ constructor: 1 });
});
