import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageContext } from "@/components/site/language";
import { RsvpForm } from "@/components/site/RsvpForm";
import type { RsvpParty } from "@/lib/site-types";

const api = vi.hoisted(() => ({ find: vi.fn(), send: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/public-site.functions", () => ({ findRsvpParty: api.find, sendRsvp: api.send }));
vi.mock("@/components/site/site-context", () => ({ usePublicSite: () => ({ site: {} }) }));
vi.mock("@/components/site/WeddingSite", () => ({ EventLinks: () => null }));

const household: RsvpParty = {
  householdName: "The Example household",
  token: "test-household-link",
  note: "",
  deadline: null,
  open: true,
  guests: [
    { id: "a", firstName: "Sam", lastName: "Example", isPlusOne: false, isChild: false, dietary: "" },
    { id: "b", firstName: "Casey", lastName: "Example", isPlusOne: false, isChild: false, dietary: "" },
  ],
  events: [
    { id: "one", name: "Ceremony", startsAt: null, venue: "", address: "", description: "", mealOptions: [], guestIds: ["a", "b"] },
    { id: "two", name: "Brunch", startsAt: null, venue: "", address: "", description: "", mealOptions: [], guestIds: ["a"] },
  ],
  responses: [{ eventId: "one", guestId: "a", response: "attending", mealChoice: null }],
  questions: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  api.find.mockResolvedValue({ status: "ok", parties: [household] });
  api.send.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("guest RSVP validation", () => {
  it("focuses and describes the first unanswered guest and event, then saves all replies", async () => {
    render(<RsvpForm slug="example" token="test-household-link" />);
    const submit = await screen.findByRole("button", { name: "Send reply" });
    const ceremony = screen.getByRole("radiogroup", { name: "Casey Example, Ceremony" });
    const brunch = screen.getByRole("radiogroup", { name: "Sam Example, Brunch" });

    fireEvent.click(submit);
    expect(api.send).not.toHaveBeenCalled();
    expect(within(ceremony).getByRole("radio", { name: "Accept" })).toHaveFocus();
    expect(ceremony).toHaveAttribute("aria-invalid", "true");
    expect(ceremony).toHaveAccessibleDescription("Choose Accept or Decline for Casey Example at Ceremony.");
    expect(brunch).not.toHaveAttribute("aria-invalid");

    fireEvent.click(within(ceremony).getByRole("radio", { name: "Decline" }));
    expect(ceremony).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    fireEvent.click(submit);
    expect(within(brunch).getByRole("radio", { name: "Accept" })).toHaveFocus();

    fireEvent.click(within(brunch).getByRole("radio", { name: "Accept" }));
    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: "Thank you!" })).toBeInTheDocument();
    expect(api.send).toHaveBeenCalledOnce();
    expect(api.send).toHaveBeenCalledWith({ data: expect.objectContaining({
      token: household.token,
      responses: [
        { eventId: "one", guestId: "a", response: "attending", mealChoice: null },
        { eventId: "one", guestId: "b", response: "declined", mealChoice: null },
        { eventId: "two", guestId: "a", response: "attending", mealChoice: null },
      ],
    }) });
  });

  it("keeps a closed RSVP read-only even if the form receives a submit event", async () => {
    api.find.mockResolvedValue({ status: "ok", parties: [{ ...household, open: false }] });
    render(<RsvpForm slug="example" token="test-household-link" />);
    const radios = await screen.findAllByRole("radio");
    expect(radios.every((radio) => radio.matches(":disabled"))).toBe(true);
    expect(screen.queryByRole("button", { name: "Send reply" })).not.toBeInTheDocument();
    fireEvent.submit(radios[0]!.closest("form")!);
    expect(api.send).not.toHaveBeenCalled();
  });
});

it("keeps the current invitation and translates feedback when the guest switches language", async () => {
  api.find.mockResolvedValue({ status: "missing" });
  const form = (locale: "es" | "en") => (
    <LanguageContext.Provider value={locale}>
      <RsvpForm slug="example" token="invalid-link" />
    </LanguageContext.Provider>
  );
  const { rerender } = render(form("en"));
  expect(await screen.findByText(/This invitation link isn't valid/)).toBeVisible();
  rerender(form("es"));
  expect(screen.getByText(/El enlace de invitación no es válido/)).toBeVisible();
  expect(api.find).toHaveBeenCalledTimes(1);
});
