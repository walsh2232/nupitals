import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { CateringDialog } from "@/components/CateringDialog";
import { cateringCsv, cateringList } from "@/lib/catering";
import { parseCsv } from "@/lib/wedding-rules";

const seating = {
  tables: [
    { id: "bay", name: "Bay" },
    { id: "pier", name: "Pier" },
  ],
  seats: [
    { table_id: "pier", guest_id: "a" },
    { table_id: "bay", guest_id: "b" },
  ],
};
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (options: unknown) => options,
  useSuspenseQuery: () => ({ data: seating }),
}));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: {} }));

const event = {
  id: "dinner",
  name: "Dinner",
  starts_at: "2027-10-05T18:00:00Z",
  invite_all: false,
  meal_options: ["Fish", "Pasta"],
  venue: "Hotel",
};
const guests = ["a", "b", "c", "withdrawn", "declined", "pending"].map((id) => ({
  id,
  name: id.toUpperCase(),
  is_child: id === "b",
  dietary: id === "a" ? "No nuts" : "",
}));
const data = {
  ...seating,
  guests,
  invites: guests
    .filter((g) => g.id !== "withdrawn")
    .map((g) => ({ guest_id: g.id, event_id: event.id })),
  responses: [
    ...guests
      .filter((g) => g.id !== "pending")
      .map((g) => ({
        guest_id: g.id,
        event_id: event.id,
        response: g.id === "declined" ? "declined" : "attending",
        meal_choice: g.id === "a" ? "Fish" : g.id === "b" ? "Soup" : null,
      })),
    { guest_id: "pending", event_id: "brunch", response: "attending", meal_choice: "Eggs" },
  ],
};

it("uses current confirmations, flags obsolete choices and sorts unseated guests last", () => {
  const rows = cateringList(event, data);
  expect(rows.map((r) => [r.id, r.table, r.review])).toEqual([
    ["b", "Bay", true],
    ["a", "Pier", false],
    ["c", "", true],
  ]);
  expect(
    cateringList({ ...event, invite_all: true, meal_options: [] }, data).find(
      (r) => r.id === "withdrawn",
    )?.review,
  ).toBe(false);
  expect(parseCsv(cateringCsv(event, [{ ...rows[0]!, name: "=1+2" }]))[1]).toEqual([
    "Dinner",
    "Bay",
    "'=1+2",
    "Yes",
    "Soup",
    "Yes",
    "",
  ]);
});

it("keeps the selection on place cards and omits private meal and dietary fields", () => {
  const input = {
    ...data,
    guests: guests.map((g) => ({
      ...g,
      first_name: g.name,
      last_name: "Guest",
      is_plus_one: false,
      household_id: "family",
      created_at: "",
      wedding_id: "wed",
      email: null,
      tags: [],
    })),
    invites: data.invites.map((row) => ({ ...row, id: row.guest_id, wedding_id: "wed" })),
    responses: data.responses.map((row) => ({
      ...row,
      id: row.guest_id,
      wedding_id: "wed",
      updated_at: "",
    })),
  };
  render(<CateringDialog weddingId="wed" event={event} data={input} />);
  fireEvent.click(screen.getByRole("button", { name: /Catering/ }));
  expect(screen.getByText("No nuts")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Guest selection"), { target: { value: "dietary" } });
  fireEvent.click(screen.getByRole("button", { name: "Show place cards" }));
  const cards = within(screen.getByRole("list", { name: "Place cards" }));
  expect(cards.getAllByRole("listitem")).toHaveLength(1);
  expect(cards.getByText("A Guest")).toBeVisible();
  expect(cards.getByText("Pier")).toBeVisible();
  expect(screen.queryByText(/Fish|No nuts|B Guest/)).toBeNull();
});
