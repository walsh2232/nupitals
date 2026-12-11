import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Route as EventsRoute } from "@/routes/_authenticated/dashboard.events";
import { Route as GuestsRoute } from "@/routes/_authenticated/dashboard.guests";
import { Route as RsvpsRoute } from "@/routes/_authenticated/dashboard.rsvps";
import { parseCsv } from "@/lib/wedding-rules";

const mocks = vi.hoisted(() => ({
  download: vi.fn(),
  clipboard: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  from: vi.fn(),
  invalidate: vi.fn(),
}));

vi.mock("@tanstack/react-query", () => ({
  useSuspenseQuery: () => ({ data }),
  useQueryClient: () => ({ invalidateQueries: mocks.invalidate }),
  queryOptions: (options: unknown) => options,
}));
vi.mock("@/hooks/use-wedding", () => ({
  useWedding: () => ({
    id: "w1", slug: "ana-and-sam", partner_one: "Ana", partner_two: "Sam",
    wedding_date: "2027-06-12", rsvp_deadline: null,
  }),
}));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-wedding-data", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/hooks/use-wedding-data")>(),
  downloadCsv: mocks.download,
}));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));

const household = (id: string, name: string, opened = false) => ({
  id, name, rsvp_token: `token-${id}`, link_opened_at: opened ? "2027-04-01" : null,
  responded_at: null, note: "",
});
const guest = (id: string, household_id: string, first_name: string, options = {}) => ({
  id, household_id, first_name, last_name: "Guest", email: null, tags: [],
  is_child: false, is_plus_one: false, dietary: "", ...options,
});
const data = {
  households: [household("h1", "Alba"), household("h2", "Müllers", true), household("h3", "Sato")],
  guests: [
    guest("g1", "h1", "Marta", { dietary: "Sesame", tags: ["friends"] }),
    guest("g2", "h2", "Zoë", { email: "zoe@example.test", tags: ["family"], dietary: "No nuts" }),
    guest("g3", "h2", "Max", { is_child: true, tags: ["friends"] }),
    guest("g4", "h3", "Kai", { is_plus_one: true }),
  ],
  events: [
    { id: "dinner", name: "Dinner", starts_at: "2027-06-12T18:30:00Z", venue: "The Grove", address: "1 Vine Rd", description: "Dress code", meal_options: ["Fish"], invite_all: false },
    { id: "brunch", name: "Brunch", starts_at: null, venue: "", address: "", description: "", meal_options: ["Toast"], invite_all: true },
  ],
  invites: [{ event_id: "dinner", guest_id: "g2" }, { event_id: "dinner", guest_id: "g3" }],
  responses: [
    { event_id: "dinner", guest_id: "g2", response: "attending", meal_choice: "Fish" },
    { event_id: "brunch", guest_id: "g1", response: "attending", meal_choice: "Toast" },
    { event_id: "brunch", guest_id: "g2", response: "declined", meal_choice: null },
  ],
  questions: [],
  answers: [],
};

function open(component: unknown) {
  const Page = component as ComponentType;
  return render(<Page />);
}

function choose(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function exportRows(filename: string) {
  const [name, csv] = mocks.download.mock.lastCall!;
  expect(name).toBe(filename);
  return parseCsv(csv);
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  mocks.clipboard.mockResolvedValue(undefined);
  vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator), {
    clipboard: { writeText: mocks.clipboard },
  }));
});

afterEach(() => vi.unstubAllGlobals());

describe("Guest planning features", () => {
  it("finds guests and households by accented names, email or name and announces the displayed count", () => {
    open(GuestsRoute.options.component);
    for (const query of ["Zoe", "MULLERS", "zoe@example.test"]) {
      choose("Search guests", query);
      expect(screen.getByRole("heading", { name: "Müllers" })).toBeVisible();
      expect(screen.queryByRole("heading", { name: "Alba" })).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Showing 1 of 3 households");
    }
    choose("Search guests", "missing");
    expect(screen.getByText("No guests match your search.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Export shown households" })).toBeDisabled();
    click("Clear filters");
    expect(screen.getByRole("heading", { name: "Alba" })).toBeVisible();
    expect(screen.getByLabelText("Search guests")).toHaveValue("");
  });

  it("combines guest type with labels and sorts whole households by size", () => {
    open(GuestsRoute.options.component);
    choose("Sort households", "size");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(["Müllers", "Alba", "Sato"]);
    choose("Filter by guest type", "child");
    expect(screen.getByRole("heading", { name: "Müllers" })).toBeVisible();
    choose("Filter by label", "family");
    expect(screen.getByText("No guests match your search.")).toBeVisible();
    choose("Filter by label", "");
    choose("Filter by guest type", "plus-one");
    expect(screen.getByRole("heading", { name: "Sato" })).toBeVisible();
    choose("Filter by guest type", "adult");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(3);
    click("Clear filters");
    expect(screen.getByLabelText("Filter by guest type")).toHaveValue("all");
    expect(screen.getByLabelText("Filter by label")).toHaveValue("");
  });

  it("exports complete shown households and keeps the full export available", () => {
    open(GuestsRoute.options.component);
    choose("Search guests", "Zoe");
    click("Export shown households");
    const rows = exportRows("visible-households.csv");
    expect(rows.slice(1).map((r) => r[0])).toEqual(["Zoë", "Max"]);
    click("Export");
    expect(exportRows("guest-list.csv")).toHaveLength(5);
  });

  it("waits for the clipboard and reports both successful and rejected copies", async () => {
    open(GuestsRoute.options.component);
    click("Copy RSVP link for Alba");
    expect(mocks.success).not.toHaveBeenCalled();
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Personal RSVP link copied"));
    expect(mocks.clipboard).toHaveBeenCalledWith(expect.stringContaining("/w/ana-and-sam/rsvp?t=token-h1"));
    mocks.clipboard.mockRejectedValueOnce(new Error("Denied"));
    click("Copy RSVP link for Alba");
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith(expect.stringContaining("Couldn't copy")));
    expect(mocks.success).toHaveBeenCalledTimes(1);
  });

  it("deduplicates labels before saving an edited guest", async () => {
    const update = vi.fn(() => ({ eq: vi.fn().mockResolvedValue({ error: null }) }));
    mocks.from.mockReturnValue({ update });
    open(GuestsRoute.options.component);
    click("Edit Alba");
    choose("Labels (comma separated)", " Friends, friends, , Family ");
    click("Save");
    await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ tags: ["Friends", "Family"] })));
  });
});

describe("Event planning features", () => {
  it("exports the venue schedule and generates calendar and directions links only when available", () => {
    open(EventsRoute.options.component);
    click("Export schedule");
    const rows = exportRows("event-schedule.csv");
    expect(rows[1]).toEqual(["Dinner", expect.stringContaining("6:30 PM"), "The Grove", "1 Vine Rd", "Dress code", "Fish"]);
    expect(rows[2]?.[1]).toBe("Time to be announced");
    const calendar = screen.getByRole("link", { name: "Download calendar event" });
    expect(calendar).toHaveAttribute("download", "dinner.ics");
    expect(decodeURIComponent(calendar.getAttribute("href")!)).toContain("DTSTART:20270612T183000");
    const map = screen.getByRole("link", { name: "Open venue map" });
    expect(new URL(map.getAttribute("href")!).searchParams.get("query")).toBe("The Grove, 1 Vine Rd");
  });

  it("copies an event into a draft and searches, selects and clears only shown guests", () => {
    open(EventsRoute.options.component);
    click("Duplicate Dinner");
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Add event");
    expect(screen.getByLabelText("Event name")).toHaveValue("Dinner (copy)");
    expect(screen.getByLabelText("Date and time (at the venue)")).toHaveValue("2027-06-12T18:30");
    expect(screen.getByLabelText("Venue")).toHaveValue("The Grove");
    expect(screen.getByRole("status")).toHaveTextContent("2 selected");
    choose("Find guests to invite", "Zoe");
    expect(screen.getByRole("checkbox", { name: "Zoë Guest" })).toBeChecked();
    expect(screen.queryByRole("checkbox", { name: "Max Guest" })).not.toBeInTheDocument();
    click("Clear shown");
    expect(screen.getByRole("status")).toHaveTextContent("1 selected");
    choose("Find guests to invite", "Marta");
    click("Select shown");
    click("Select shown");
    expect(screen.getByRole("status")).toHaveTextContent("2 selected");
    choose("Find guests to invite", "missing");
    expect(screen.getByRole("button", { name: "Select shown" })).toBeDisabled();
    expect(screen.getByText("No guests match your search.")).toBeVisible();
    click("Cancel");
    expect(mocks.from).not.toHaveBeenCalled();
    click("Edit Dinner");
    expect(screen.getByLabelText("Find guests to invite")).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: "Zoë Guest" })).toBeChecked();
  });

  it("saves a duplicate as a new event with distinct meal options and copied invitations", async () => {
    const insertEvent = vi.fn(() => ({ select: () => ({ single: async () => ({ data: { id: "new-event" }, error: null }) }) }));
    const insertInvites = vi.fn().mockResolvedValue({ error: null });
    mocks.from.mockImplementation((table) => table === "events" ? { insert: insertEvent } : {
      delete: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }),
      insert: insertInvites,
    });
    open(EventsRoute.options.component);
    click("Duplicate Dinner");
    choose("Meal choices (comma separated, optional)", " Fish,fish,, Vegetarian ");
    click("Save");
    await waitFor(() => expect(mocks.success).toHaveBeenCalledWith("Event saved"));
    expect(insertEvent).toHaveBeenCalledWith(expect.objectContaining({ name: "Dinner (copy)", meal_options: ["Fish", "Vegetarian"], invite_all: false }));
    expect(insertInvites).toHaveBeenCalledWith([
      { wedding_id: "w1", event_id: "new-event", guest_id: "g2" },
      { wedding_id: "w1", event_id: "new-event", guest_id: "g3" },
    ]);
  });
});

describe("RSVP planning features", () => {
  it("searches outstanding households, filters opens and exports only matching rows without tokens", () => {
    open(RsvpsRoute.options.component);
    const followups = within(screen.getByRole("region", { name: "Still waiting on" }));
    expect(followups.getByText("2 replies outstanding")).toBeVisible();
    expect(followups.getByText("1 reply outstanding")).toBeVisible();
    choose("Search follow-ups", "mullers");
    expect(followups.getByText("Müllers")).toBeVisible();
    expect(followups.queryByText("Sato")).not.toBeInTheDocument();
    choose("Filter follow-ups by link status", "unopened");
    expect(followups.getByText("No households match these filters.")).toBeVisible();
    expect(followups.getByRole("button", { name: "Export follow-ups" })).toBeDisabled();
    choose("Filter follow-ups by link status", "opened");
    click("Export follow-ups");
    expect(exportRows("rsvp-follow-ups.csv").slice(1)).toEqual([["Müllers", "Yes", "2"]]);
    expect(mocks.download.mock.lastCall?.[1]).not.toContain("token-");
  });

  it("scopes caterer lists to attendees of the selected event and exports totals", () => {
    open(RsvpsRoute.options.component);
    const dietary = within(screen.getByRole("region", { name: "Dietary needs" }));
    expect(dietary.getByText("Zoë Guest")).toBeVisible();
    expect(dietary.getByText("Marta Guest")).toBeVisible();
    choose("Filter dietary needs by event", "dinner");
    expect(dietary.queryByText("Marta Guest")).not.toBeInTheDocument();
    click("Export dietary needs");
    expect(exportRows("dietary-needs.csv").slice(1)).toEqual([["Zoë Guest", "No nuts", "Dinner"]]);
    choose("Filter dietary needs by event", "brunch");
    expect(dietary.queryByText("Zoë Guest")).not.toBeInTheDocument();
    click("Export dietary needs");
    expect(exportRows("dietary-needs.csv").slice(1)).toEqual([["Marta Guest", "Sesame", "Brunch"]]);
    click("Export meal counts");
    expect(exportRows("meal-counts.csv").slice(1)).toEqual([["Dinner", "Fish", "1"], ["Brunch", "Toast", "1"]]);
  });
});
