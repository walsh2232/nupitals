import { describe, expect, it } from "vitest";

import {
  computeTotals,
  directionsUrl,
  findHouseholdIdsByName,
  isInvited,
  isRsvpOpen,
  isValidSlug,
  mapGuestCsv,
  selectAudience,
  suggestSlug,
  summarizeRsvp,
  toCsv,
} from "@/lib/wedding-rules";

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

  it("counts only current invitations and keeps a partial decline outstanding", () => {
    const dinner = events[1]!;
    const brunch = { id: "brunch", invite_all: false };
    const totals = computeTotals(
      ["g1", "g2"], [dinner, brunch], [...invites, { event_id: "brunch", guest_id: "g1" }],
      [
        { event_id: "dinner", guest_id: "g1", response: "declined", meal_choice: null },
        { event_id: "dinner", guest_id: "g2", response: "attending", meal_choice: null },
      ],
    );
    expect(totals).toMatchObject({ invited: 1, attending: 0, declined: 0, awaiting: 1 });
  });

  it("tracks outstanding invitations and dietary needs using current event membership", () => {
    const summary = summarizeRsvp(
      [
        { id: "g1", household_id: "h1", dietary: "Gluten-free" },
        { id: "g2", household_id: "h1", dietary: "" },
        { id: "g3", household_id: "h2", dietary: "Dairy-free" },
        { id: "g4", household_id: "h3", dietary: "Nut allergy" },
      ],
      [events[1]!],
      [...invites, { event_id: "dinner", guest_id: "g2" }, { event_id: "dinner", guest_id: "g3" }],
      [
        { event_id: "dinner", guest_id: "g1", response: "attending", meal_choice: null },
        { event_id: "dinner", guest_id: "g3", response: "declined", meal_choice: null },
        { event_id: "dinner", guest_id: "g4", response: "attending", meal_choice: null },
      ],
    );
    expect(summary.invitedHouseholds).toEqual(new Set(["h1", "h2"]));
    expect(summary.waitingHouseholds).toEqual(new Set(["h1"]));
    expect(summary.dietaryGuestIds).toEqual(new Set(["g1"]));
  });
});

describe("guest spreadsheet import", () => {
  it("maps first/last name columns, groups households and splits labels", () => {
    const csv = 'First Name,Last Name,Email,Household,Tags\nAnna,Müller,anna@example.com,The Müllers,family;bride\nBen,Müller,,The Müllers,family\n"Smith, Jr.",Cole,,,';
    expect(mapGuestCsv(csv)).toEqual([
      { firstName: "Anna", lastName: "Müller", email: "anna@example.com", household: "The Müllers", tags: ["family", "bride"] },
      { firstName: "Ben", lastName: "Müller", email: null, household: "The Müllers", tags: ["family"] },
      { firstName: "Smith, Jr.", lastName: "Cole", email: null, household: "Smith, Jr. Cole", tags: [] },
    ]);
  });
  it("splits a single Name column and skips blank rows", () => {
    expect(mapGuestCsv("Name,Email\nMaria de la Cruz,m@example.com\n,\n")).toEqual([
      { firstName: "Maria", lastName: "de la Cruz", email: "m@example.com", household: "Maria de la Cruz", tags: [] },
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

import { calendarStamp, declinedGuestIds, effectiveTheme, eventCalendar, seatingSummary } from "@/lib/wedding-rules";

describe("plans, calendar and seating", () => {
  const themes: { id: string; premium?: true }[] = [{ id: "garden" }, { id: "noir", premium: true }];

  it("shows a Premium design only when the wedding has Premium", () => {
    expect(effectiveTheme("noir", true, themes)).toBe("noir");
    expect(effectiveTheme("noir", false, themes)).toBe("garden");
    expect(effectiveTheme("garden", false, themes)).toBe("garden");
    expect(effectiveTheme("unknown", true, themes)).toBe("garden");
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

  it("builds directions from a nonblank venue or address and encodes special characters", () => {
    expect(directionsUrl("  ", " ")).toBeNull();
    const map = new URL(directionsUrl("  ", "  1 Vine Rd, São Paulo & Co.  ")!);
    expect(map.origin).toBe("https://www.google.com");
    expect(map.searchParams.get("query")).toBe("1 Vine Rd, São Paulo & Co.");
  });

  it("folds long calendar lines by UTF-8 bytes and escapes all newline forms", () => {
    const description = "🌿".repeat(40);
    const calendar = eventCalendar({
      id: "e1", name: "Ceremony", startsAt: "2027-06-12T16:30:00Z",
      venue: "", address: "", description: `${description}\rFirst\r\nSecond\nThird`,
    }, "Emma & Noah")!;
    const ics = decodeURIComponent(calendar.ics.split(",")[1]!);
    const encoder = new TextEncoder();
    expect(ics.split("\r\n").every((line) => encoder.encode(line).length <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, "")).toContain(`DESCRIPTION:${description}\\nFirst\\nSecond\\nThird\r\n`);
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

import { autoSeat } from "@/lib/wedding-rules";

describe("automatic seating", () => {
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
