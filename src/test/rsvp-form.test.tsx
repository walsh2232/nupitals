import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageContext } from "@/components/site/language";
import { RsvpForm } from "@/components/site/RsvpForm";
import type { RsvpParty } from "@/lib/site-types";

const api = vi.hoisted(() => ({ find: vi.fn(), send: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/public-site.functions", () => ({ findRsvpParty: api.find, sendRsvp: api.send }));
vi.mock("@/components/site/site-context", () => ({
  usePublicSite: () => ({ site: { partnerOne: "Ana", partnerTwo: "Ben" } }),
}));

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

function savedCalendar() {
  const link = screen.getByRole("link", { name: /Download calendar|Descargar calendario/ });
  return decodeURIComponent(link.getAttribute("href")!.split(",")[1]!);
}

const weekend: RsvpParty = {
  ...household,
  note: "Private note",
  guests: household.guests.map((guest) => ({ ...guest, dietary: "Peanut allergy" })),
  events: [
    { ...household.events[1]!, startsAt: "2027-06-13T10:00:00Z" },
    { ...household.events[0]!, startsAt: "2027-06-12T16:00:00Z", venue: "The Grove" },
  ],
  responses: [
    ...household.responses,
    { eventId: "one", guestId: "b", response: "attending", mealChoice: "Fish" },
    { eventId: "two", guestId: "a", response: "attending", mealChoice: null },
    // An old invitation for Casey has been withdrawn.
    { eventId: "two", guestId: "b", response: "attending", mealChoice: null },
  ],
};

it("reopens a closed invitation in Spanish and scopes the calendar to current attendees", async () => {
  api.find.mockResolvedValue({ status: "ok", parties: [{ ...weekend, open: false }] });
  render(
    <LanguageContext.Provider value="es">
      <RsvpForm slug="example" token={weekend.token} />
    </LanguageContext.Provider>,
  );
  fireEvent.click(await screen.findByText("Tu itinerario guardado"));
  expect(screen.getAllByRole("listitem").map((li) => li.querySelector("h3")?.textContent)).toEqual([
    "Ceremony",
    "Brunch",
  ]);
  expect(screen.getByText("Asisten · Sam Example, Casey Example")).toBeVisible();
  const calendar = savedCalendar();
  expect(calendar.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(calendar).not.toMatch(/Example|test-household-link|Private note|Peanut allergy|Fish/);
  fireEvent.change(screen.getByRole("combobox", { name: "Ver eventos de" }), {
    target: { value: "b" },
  });
  expect(screen.getAllByRole("listitem")).toHaveLength(1);
  expect(savedCalendar()).toContain("Ceremony");
  expect(savedCalendar()).not.toContain("Brunch");
  expect(api.send).not.toHaveBeenCalled();
});

it("updates the saved calendar only after the changed reply succeeds", async () => {
  api.find.mockResolvedValue({ status: "ok", parties: [weekend] });
  api.send.mockResolvedValueOnce({ ok: false, error: "Try again" });
  render(<RsvpForm slug="example" token={weekend.token} />);
  fireEvent.click(await screen.findByText("Your saved itinerary"));
  const brunch = screen.getByRole("radiogroup", { name: "Sam Example, Brunch" });
  fireEvent.click(within(brunch).getByRole("radio", { name: "Decline" }));
  fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Try again");
  expect(savedCalendar()).toContain("Brunch");
  fireEvent.click(screen.getByRole("button", { name: "Send reply" }));
  await screen.findByRole("heading", { name: "Thank you!" });
  expect(screen.getByRole("link", { name: "Get directions" })).toHaveAttribute(
    "href",
    expect.stringContaining("The%20Grove"),
  );
  expect(savedCalendar()).not.toContain("Brunch");
  expect(savedCalendar()).toContain("Ceremony");
  fireEvent.click(screen.getByRole("button", { name: "Change my reply" }));
  fireEvent.click(screen.getByText("Your saved itinerary"));
  expect(savedCalendar()).not.toContain("Brunch");
});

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
    expect(screen.getAllByText("Time to be announced")).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /Download calendar/ })).not.toBeInTheDocument();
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
