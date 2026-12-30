import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { GiftClaim } from "@/components/site/GiftClaim";
import { SiteContext } from "@/components/site/site-context";
import type { RegistryEntry, SiteData } from "@/lib/site-types";

const claim = vi.fn();
const undo = vi.fn();
vi.mock("@/lib/public-site.functions", () => ({ claimGift: "claim", undoGift: "undo" }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: string) => (fn === "claim" ? claim : undo) }));

const gift: RegistryEntry = { id: "11111111-1111-4111-8111-111111111111", kind: "gift", title: "Mixer", description: "", url: "", photoUrl: null, priceCents: null, quantity: 1, claimed: 0, raisedCents: 0 };
const refresh = vi.fn(async () => undefined);
const show = (item: RegistryEntry) =>
  render(
    <SiteContext.Provider value={{ site: {} as SiteData, password: "secret", refresh }}>
      <GiftClaim slug="ana-ben" item={item} currency="USD" />
    </SiteContext.Provider>,
  );

beforeEach(() => {
  window.localStorage.clear();
  claim.mockReset();
  undo.mockReset();
  refresh.mockClear();
});

it("claims a gift, remembers it and lets the guest undo", async () => {
  claim.mockResolvedValue({ ok: true, token: "22222222-2222-4222-8222-222222222222", paymentNote: "" });
  undo.mockResolvedValue({ ok: true });
  show(gift);
  fireEvent.click(screen.getByRole("button", { name: "I'll give this" }));
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ana" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm gift" }));
  await screen.findByText("Thank you. This gift is marked as yours to give.");
  expect(claim).toHaveBeenCalledWith({ data: { slug: "ana-ben", password: "secret", itemId: gift.id, name: "Ana", email: "", quantity: 1, amountCents: null, message: "" } });
  expect(refresh).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "I changed my mind" }));
  await screen.findByRole("button", { name: "I'll give this" });
  expect(undo).toHaveBeenCalledWith({ data: { slug: "ana-ben", token: "22222222-2222-4222-8222-222222222222" } });
});

it("requires an amount for a fund and reveals payment details only afterwards", async () => {
  claim.mockResolvedValue({ ok: true, token: "33333333-3333-4333-8333-333333333333", paymentNote: "IBAN 123" });
  show({ ...gift, kind: "fund", title: "Honeymoon" });
  fireEvent.click(screen.getByRole("button", { name: "Contribute" }));
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Ben" } });
  fireEvent.change(screen.getByLabelText("Amount (USD)"), { target: { value: "abc" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm contribution" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Enter the amount");
  expect(claim).not.toHaveBeenCalled();
  expect(screen.queryByText("IBAN 123")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Amount (USD)"), { target: { value: "75.50" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm contribution" }));
  await screen.findByText("IBAN 123");
  expect(claim.mock.calls[0]?.[0].data.amountCents).toBe(7550);
});

it("shows the server's reason when a gift was just taken", async () => {
  claim.mockResolvedValue({ ok: false, error: "Someone else has just chosen this gift." });
  show(gift);
  fireEvent.click(screen.getByRole("button", { name: "I'll give this" }));
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Cy" } });
  fireEvent.click(screen.getByRole("button", { name: "Confirm gift" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Someone else has just chosen this gift."));
  expect(window.localStorage.length).toBe(0);
});

it("does not offer a gift that is already taken", () => {
  show({ ...gift, claimed: 1 });
  expect(screen.getByText("Someone is already giving this.")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});
