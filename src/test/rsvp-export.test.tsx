import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { rsvpRepliesCsv } from "@/lib/rsvp-export";
import { parseCsv } from "@/lib/wedding-rules";
import { Route } from "@/routes/_authenticated/dashboard.rsvps";

const mocks = vi.hoisted(() => ({ useSuspenseQuery: vi.fn(), downloadCsv: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: ComponentType }) => ({ options }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useSuspenseQuery: mocks.useSuspenseQuery,
}));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: {} }));
vi.mock("@/hooks/use-wedding", () => ({
  useWedding: () => ({ id: "wedding", slug: "example", rsvp_deadline: null }),
  weddingQuery: { queryKey: ["wedding"] },
}));
vi.mock("@/hooks/use-wedding-data", () => ({
  guestDataQuery: () => ({ queryKey: ["guests"] }),
  guestFullName: ({ name }: { name: string }) => name,
  downloadCsv: mocks.downloadCsv,
}));
afterEach(cleanup);

const data: Parameters<typeof rsvpRepliesCsv>[0] = {
  households: [
    { id: "h1", name: "Adams", note: "See you there!" },
    { id: "h2", name: "Baker", note: null },
  ],
  guests: [
    { id: "a", household_id: "h1", name: "Alex Adams", dietary: "No nuts" },
    { id: "b", household_id: "h2", name: "Sam Baker", dietary: "" },
    { id: "c", household_id: "h1", name: "Casey Adams", dietary: "" },
  ],
  events: [
    { id: "e1", name: "Dinner", invite_all: true },
    { id: "e2", name: "Brunch", invite_all: false },
  ],
  invites: [{ event_id: "e2", guest_id: "a" }],
  responses: [
    { event_id: "e1", guest_id: "a", response: "attending", meal_choice: "Fish" },
    { event_id: "e1", guest_id: "b", response: "declined", meal_choice: "Stale meal" },
    { event_id: "e2", guest_id: "b", response: "attending", meal_choice: "Stale invite" },
  ],
  questions: [{ id: "q", prompt: "A song, please" }],
  answers: [{ question_id: "q", household_id: "h1", answer: "A song, with commas" }],
};

describe("RSVP replies export", () => {
  it("keeps household members together and keeps the existing CSV columns", () => {
    const [header, ...rows] = parseCsv(rsvpRepliesCsv(data));
    expect(header).toEqual(["Household", "Guest", "Dinner", "Dinner meal", "Brunch", "Brunch meal", "Dietary needs", "A song, please", "Note"]);
    expect(rows.map((row) => row.slice(0, 2))).toEqual([
      ["Adams", "Alex Adams"], ["Adams", "Casey Adams"], ["Baker", "Sam Baker"],
    ]);
    expect(rows[0]?.slice(6)).toEqual(["No nuts", "A song, with commas", "See you there!"]);
    expect(rows[1]?.slice(7)).toEqual(["A song, with commas", "See you there!"]);
  });

  it("distinguishes pending and uninvited and omits irrelevant meal choices", () => {
    const [, alex, casey, sam] = parseCsv(rsvpRepliesCsv(data));
    expect(alex?.slice(2, 6)).toEqual(["attending", "Fish", "no reply", ""]);
    expect(casey?.slice(2, 6)).toEqual(["no reply", "", "not invited", ""]);
    expect(sam?.slice(2, 6)).toEqual(["declined", "", "not invited", ""]);
  });

  it("retains a guest when their household record is not in the loaded snapshot", () => {
    const guests = [...data.guests, { id: "d", household_id: "missing", name: "Guest without household row", dietary: "" }];
    const rows = parseCsv(rsvpRepliesCsv({ ...data, guests }));
    expect(rows).toHaveLength(5);
    expect(rows.at(-1)?.slice(0, 2)).toEqual(["", "Guest without household row"]);
  });
});

it("downloads the grouped CSV through the dashboard Export replies button", () => {
  mocks.useSuspenseQuery.mockReturnValue({ data });
  const Page = Route.options.component!;
  render(<Page />);
  fireEvent.click(screen.getByRole("button", { name: "Export replies" }));
  expect(mocks.downloadCsv).toHaveBeenCalledExactlyOnceWith("rsvp-replies.csv", rsvpRepliesCsv(data));
});
