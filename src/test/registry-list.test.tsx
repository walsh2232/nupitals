import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";

import { RegistryList } from "@/components/site/Registry";
import type { RegistryEntry } from "@/lib/site-types";

const entry: RegistryEntry = { id: "a", kind: "gift", title: "Stand mixer", description: "", url: "https://www.shop.example/mixer", photoUrl: null, priceCents: 24900, quantity: 2, claimed: 1, raisedCents: 0 };

it("shows what is still wanted and where to buy it", () => {
  render(<RegistryList registry={{ currency: "USD", items: [entry, { ...entry, id: "b", title: "Vase", quantity: 1, claimed: 1, url: "" }] }} claim={(item) => <button>{`Give ${item.title}`}</button>} />);
  expect(screen.getByText("1 of 2 still wanted", { exact: false })).toBeInTheDocument();
  expect(screen.getAllByText("$249")).toHaveLength(2);
  expect(screen.getByRole("link", { name: /shop\.example/ })).toHaveAttribute("rel", "noopener noreferrer");
  expect(screen.getByText("Already chosen", { exact: false })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Give Vase" })).toBeInTheDocument();
});

it("shows progress toward a fund goal without naming givers", () => {
  render(<RegistryList registry={{ currency: "EUR", items: [{ ...entry, kind: "fund", title: "Honeymoon", priceCents: 100000, raisedCents: 25000, url: "" }] }} claim={() => null} />);
  expect(screen.getByRole("progressbar", { name: "Honeymoon progress" })).toHaveAttribute("aria-valuenow", "25");
  expect(screen.getByText("€250")).toBeInTheDocument();
});

it("tells guests when nothing has been added yet", () => {
  render(<RegistryList registry={{ currency: "USD", items: [] }} claim={() => null} />);
  expect(screen.getByText("The registry is coming soon.")).toBeInTheDocument();
});
