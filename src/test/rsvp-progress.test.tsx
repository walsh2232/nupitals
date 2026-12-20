import { render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";

import { householdReplyStatuses, selectAudience } from "@/lib/wedding-rules";
import { Route } from "@/routes/_authenticated/dashboard.rsvps";

const mocks = vi.hoisted(() => ({ useSuspenseQuery: vi.fn() }));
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
  downloadCsv: vi.fn(),
}));

const timestamp = "2026-12-20T06:00:00Z";
const households = [
  { id: "partial", name: "The Newmans", responded_at: timestamp, link_opened_at: timestamp },
  { id: "complete", name: "The Coopers", responded_at: timestamp, link_opened_at: timestamp },
  { id: "none", name: "The Smiths", responded_at: null, link_opened_at: null },
  { id: "waiting", name: "The Flynns", responded_at: timestamp, link_opened_at: timestamp },
].map((h) => ({ ...h, rsvp_token: h.id, note: "" }));

function guest(id: string, household_id: string) {
  return { id, household_id, name: id, dietary: "", tags: [] };
}
const guests = [guest("a", "partial"), guest("b", "partial"), guest("c", "complete"), guest("d", "none"), guest("e", "waiting")];
const events = [{ id: "ceremony", name: "Ceremony", invite_all: false }, { id: "brunch", name: "Brunch", invite_all: false }];
function row(event_id: string, guest_id: string) { return { event_id, guest_id }; }
const invites = [row("ceremony", "a"), row("ceremony", "b"), row("ceremony", "c"), row("brunch", "a"), row("brunch", "e")];
const responses = [
  { ...row("ceremony", "a"), response: "attending", meal_choice: null },
  { ...row("ceremony", "c"), response: "declined", meal_choice: null },
  { ...row("ceremony", "d"), response: "attending", meal_choice: null }, // No longer invited.
  { ...row("removed", "e"), response: "attending", meal_choice: null }, // Old event.
];
const data = { households, guests, events, invites, responses, questions: [], answers: [] };

describe("current household RSVP progress", () => {
  it("finds missing choices on new guests or events and ignores stale replies", () => {
    const statuses = householdReplyStatuses(households, guests, data);
    expect(Object.fromEntries(statuses)).toEqual({
      partial: "partial", complete: "complete", none: "no-invitation", waiting: "awaiting",
    });
    expect(selectAudience("pending", households, guests, data)).toEqual(["partial", "waiting"]);
  });

  it("recalculates when an event becomes open to everyone", () => {
    const schedule = { ...data, events: [{ ...events[0]!, invite_all: true }, events[1]!] };
    expect(selectAudience("pending", households, guests, schedule)).toEqual(["partial", "waiting"]);
    // The Smiths now have a valid choice for the open event, and their existing reply matches it.
    expect(householdReplyStatuses(households, guests, schedule).get("none")).toBe("complete");
    expect(selectAudience("pending", households, guests, { ...schedule, responses: responses.filter((r) => r.guest_id !== "d") }))
      .toEqual(["partial", "none", "waiting"]);
  });

  it("keeps contact-only form submissions when no events have been added", () => {
    const schedule = { ...data, events: [] };
    expect(selectAudience("pending", households, guests, schedule)).toEqual(["none"]);
  });

  it("shows the same outstanding households in the dashboard list and progress bar", () => {
    mocks.useSuspenseQuery.mockReturnValue({ data });
    const Page = Route.options.component!;
    render(<Page />);
    expect(screen.getByRole("progressbar", { name: "Complete household replies" })).toHaveAttribute("aria-valuenow", "33");
    expect(screen.getByText("1 of 3 households have fully replied")).toBeVisible();
    const waiting = within(screen.getByRole("region", { name: "Still waiting on" }));
    expect(waiting.getByText("The Newmans")).toBeVisible();
    expect(waiting.getByText("The Flynns")).toBeVisible();
    expect(waiting.getByText("Some replies still missing")).toBeVisible();
    expect(waiting.queryByText("The Smiths")).not.toBeInTheDocument();
    expect(waiting.queryByText("The Coopers")).not.toBeInTheDocument();
  });
});
