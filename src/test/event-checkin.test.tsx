import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CheckInEvent, RosterGuest } from "@/lib/event-checkin";
import { parseCsv } from "@/lib/wedding-rules";
import { Route } from "@/routes/_authenticated/dashboard.check-in";

const mocks = vi.hoisted(() => ({
  rpc: vi.fn(),
  from: vi.fn(),
  downloadCsv: vi.fn(),
  toastError: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: ComponentType }) => ({ options }),
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("@/integrations/supabase/browser", () => ({
  supabase: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/hooks/use-wedding", () => ({ useWedding: () => ({ id: "wedding" }) }));
vi.mock("@/hooks/use-wedding-data", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/use-wedding-data")>()),
  downloadCsv: mocks.downloadCsv,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: mocks.toastError } }));

const arrival = "2026-12-30T12:18:00.456789Z";
const events: CheckInEvent[] = [
  { id: "dinner", name: "Dinner", starts_at: "2026-12-30T19:00:00Z", venue: "Garden" },
  { id: "brunch", name: "Brunch", starts_at: null, venue: "" },
];
const ana: RosterGuest = {
  guest_id: "ana",
  first_name: "Ána",
  last_name: "O'Connor",
  household: "De la Rosa",
  table_name: "Garden 3",
  reply: "attending",
  arrival: "",
  is_plus_one: false,
  revision: 0,
};
const jo: RosterGuest = {
  ...ana,
  guest_id: "jo",
  first_name: "Jo",
  household: "=2+2",
  reply: "pending",
};
const li: RosterGuest = {
  ...ana,
  guest_id: "li",
  first_name: "美",
  last_name: "李",
  reply: "declined",
};
const Page = Route.options.component!;

function paged<T>(rows: T[]) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    range: (from: number, to: number) =>
      Promise.resolve({ data: rows.slice(from, to + 1), error: null }),
  };
  return builder;
}

function openPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.from.mockReturnValue(paged(events));
});
afterEach(cleanup);

it("switches events and finds guests by partial or household name, with arrival and undo scoped to confirmed guests", async () => {
  let dinner = [ana, jo, li];
  mocks.rpc.mockImplementation((fn, args) => {
    if (fn === "event_checkin_roster") {
      return paged(args.occasion === "dinner" ? dinner : [jo]);
    }
    dinner = dinner.map((row) =>
      row.guest_id === args.guest
        ? { ...row, arrival: args.arrived ? arrival : "", revision: row.revision + 1 }
        : row,
    );
    return Promise.resolve({ error: null });
  });
  openPage();
  const checkIn = await screen.findByRole("button", { name: "Check in Ána O'Connor, De la Rosa" });
  const roster = screen.getByRole("region", { name: "Event roster" });
  expect(within(roster).getByText("No reply")).toBeVisible();
  expect(within(roster).getByText("Declined")).toBeVisible();
  expect(within(roster).getAllByRole("button", { name: /check in/i })).toEqual([checkIn]);
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "ana ocon" } });
  expect(within(roster).getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(checkIn);
  await screen.findByRole("button", {
    name: "Undo arrival for Ána O'Connor, De la Rosa",
  });
  expect(mocks.rpc).toHaveBeenCalledWith("set_event_arrival", {
    site: "wedding",
    occasion: "dinner",
    guest: "ana",
    arrived: true,
    expected_revision: 0,
  });
  expect(within(roster).getByRole("progressbar")).toHaveAttribute("aria-valuetext", "1 of 1");
  fireEvent.change(search, { target: { value: "de la rosa" } });
  expect(within(roster).getAllByRole("listitem")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Export roster" }));
  const [filename, csv] = mocks.downloadCsv.mock.calls[0]!;
  expect(filename).toBe("check-in-dinner.csv");
  expect(parseCsv(csv)).toEqual([
    ["Event", "Household", "Guest", "Table", "RSVP", "Status", "Arrival time (UTC)"],
    ["Dinner", "De la Rosa", "Ána O'Connor", "Garden 3", "attending", "Arrived", arrival],
    ["Dinner", "'=2+2", "Jo O'Connor", "Garden 3", "pending", "", ""],
    ["Dinner", "De la Rosa", "美 李", "Garden 3", "declined", "", ""],
  ]);
  fireEvent.change(search, { target: { value: "李" } });
  expect(within(roster).getAllByRole("listitem")).toHaveLength(1);
  expect(screen.getByText("美 李")).toBeVisible();
  fireEvent.change(search, { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: /1 arrived/i }));
  expect(within(roster).getAllByRole("listitem")).toHaveLength(1);
  fireEvent.click(
    screen.getByRole("button", { name: "Undo arrival for Ána O'Connor, De la Rosa" }),
  );
  await screen.findByText("No guests match this search and status.");
  expect(mocks.rpc).toHaveBeenCalledWith("set_event_arrival", {
    site: "wedding",
    occasion: "dinner",
    guest: "ana",
    arrived: false,
    expected_revision: 1,
  });
  fireEvent.change(screen.getByRole("combobox", { name: "Event" }), {
    target: { value: "brunch" },
  });
  expect(await screen.findByText("Jo O'Connor")).toBeVisible();
  expect(screen.queryByText("Ána O'Connor")).not.toBeInTheDocument();
  expect(mocks.rpc).toHaveBeenCalledWith("event_checkin_roster", {
    site: "wedding",
    occasion: "brunch",
  });
});

it("shows recorded arrivals after an RSVP changes and keeps confirmed progress accurate", async () => {
  mocks.rpc.mockReturnValue(paged([ana, { ...li, arrival, revision: 1 }]));
  openPage();
  fireEvent.click(await screen.findByRole("button", { name: "1 Arrived" }));
  expect(screen.getByText("美 李")).toBeVisible();
  expect(screen.getByText("Declined")).toBeVisible();
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "0 of 1");
  expect(screen.queryByRole("button", { name: /undo arrival/i })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Export roster" }));
  expect(parseCsv(mocks.downloadCsv.mock.calls[0]![1])).toContainEqual(
    ["Dinner", "De la Rosa", "美 李", "Garden 3", "declined", "Arrived", arrival],
  );
});

it("searches beyond the API row cap and the visible page", async () => {
  const rows = Array.from({ length: 1000 }, (_, index) => ({ ...jo, guest_id: String(index) }));
  mocks.rpc.mockReturnValue(paged([...rows, ana]));
  openPage();
  const search = await screen.findByRole("searchbox");
  expect(screen.getByRole("status")).toHaveTextContent("1001 guests");
  expect(screen.getAllByRole("listitem")).toHaveLength(50);
  fireEvent.change(search, { target: { value: "ana" } });
  expect(screen.getByRole("button", { name: /^Check in Ána/ })).toBeEnabled();
  expect(mocks.rpc).toHaveBeenCalledTimes(2);
});

it("disables stale actions on a failed refresh until the roster recovers", async () => {
  mocks.rpc
    .mockReturnValueOnce(paged([ana]))
    .mockReturnValueOnce({
      order() {
        return this;
      },
      range: () => Promise.resolve({ data: null, error: { message: "offline" } }),
    })
    .mockReturnValue(paged([ana]));
  openPage();
  const checkIn = await screen.findByRole("button", { name: /^Check in Ána/ });
  fireEvent.click(screen.getByRole("button", { name: "Refresh roster" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn’t update the roster");
  expect(checkIn).toBeDisabled();
  expect(screen.getByRole("button", { name: "Export roster" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await waitFor(() => expect(checkIn).toBeEnabled());
});

it("refreshes after a status conflict and shows the authoritative arrival change", async () => {
  let current = ana;
  mocks.rpc.mockImplementation((fn) => {
    if (fn === "event_checkin_roster") return paged([current]);
    current = { ...ana, reply: "declined", revision: 2 };
    return Promise.resolve({ error: { message: "not_eligible" } });
  });
  openPage();
  fireEvent.click(await screen.findByRole("button", { name: /^Check in Ána/ }));
  expect(await screen.findByText("Declined")).toBeVisible();
  expect(mocks.toastError).toHaveBeenCalledWith(
    "The guest’s status changed. Check the updated roster.",
  );
  expect(screen.queryByRole("button", { name: /^Check in Ána/ })).not.toBeInTheDocument();
});
