import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, expect, it, vi } from "vitest";

import type { Tables } from "@/integrations/supabase/types";
import { Route } from "@/routes/_authenticated/dashboard.planner";

const api = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: api }));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: ComponentType }) => ({
    options,
    useSearch: () => ({ section: "vendor" }),
    useNavigate: () => vi.fn(),
  }),
}));
vi.mock("@/hooks/use-wedding", () => ({
  useWedding: () => ({ id: "wedding", currency: "USD" }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

type Quote = Tables<"vendor_quotes">;
const vendor = { id: "vendor", wedding_id: "wedding", title: "Florist", kind: "vendor" };
const basic: Quote = {
  id: "basic",
  vendor_id: "vendor",
  wedding_id: "wedding",
  vendor_kind: "vendor",
  name: "Bouquets",
  currency: "USD",
  price_cents: 25000,
  status: "Received",
  selected: true,
  inclusions: "",
  reference_url: "",
  expires_on: null,
};

function openVendors(initial: Quote[]) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false } },
  });
  client.setQueryData(["planning", "wedding"], { plans: [vendor], payments: [] });
  let quotes = initial;
  const table = {
    select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn(async () => ({ data: quotes, error: null })),
    insert: vi.fn(async (quote: Quote) => {
      quotes = [...quotes, { ...quote, selected: false }];
      return { error: null };
    }),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ error: null }),
  };
  api.from.mockReturnValue(table);
  api.rpc.mockImplementation(async (_, args) => {
    quotes = quotes.map((quote) => ({ ...quote, selected: quote.id === args.p_quote }));
    return { error: null };
  });
  const Page = Route.options.component!;
  render(
    <QueryClientProvider client={client}>
      <Page />
    </QueryClientProvider>,
  );
  return table;
}

it("adds a shortlist alternative, compares prices, and replaces a selection through Planner", async () => {
  const table = openVendors([basic]);
  fireEvent.click(await screen.findByRole("button", { name: "Add quote" }));
  const form = within(screen.getByRole("dialog"));
  fireEvent.change(form.getByLabelText("Quote name"), { target: { value: "Full service" } });
  fireEvent.change(form.getByLabelText("Total price (USD)"), { target: { value: "399.50" } });
  fireEvent.change(form.getByLabelText("Status"), { target: { value: "Shortlisted" } });
  fireEvent.change(form.getByLabelText("Inclusions"), { target: { value: "Delivery and setup" } });
  fireEvent.change(form.getByLabelText("Valid through"), { target: { value: "2099-04-19" } });
  const link = form.getByLabelText("Reference link (HTTPS)");
  fireEvent.change(link, { target: { value: "http://example.org/q" } });
  fireEvent.click(form.getByRole("button", { name: "Save quote" }));
  expect(form.getByRole("alert")).toHaveTextContent("HTTPS");
  expect(table.insert).not.toHaveBeenCalled();
  fireEvent.change(link, { target: { value: "https://example.org/q" } });
  fireEvent.click(form.getByRole("button", { name: "Save quote" }));
  expect(await screen.findByText("$149.50 above lowest")).toBeInTheDocument();
  expect(table.insert).toHaveBeenCalledExactlyOnceWith({
    id: expect.any(String),
    wedding_id: "wedding",
    vendor_id: "vendor",
    name: "Full service",
    price_cents: 39950,
    currency: "USD",
    inclusions: "Delivery and setup",
    status: "Shortlisted",
    expires_on: "2099-04-19",
    reference_url: "https://example.org/q",
  });
  expect(screen.getByRole("link", { name: "example.org" })).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  expect(screen.getByText("1 selected across all vendors · $250")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Select instead" }));
  expect(await screen.findByText("1 selected across all vendors · $399.50")).toBeInTheDocument();
  expect(api.rpc).toHaveBeenCalledExactlyOnceWith("select_vendor_quote", {
    p_wedding: "wedding",
    p_vendor: "vendor",
    p_quote: table.insert.mock.calls[0]?.[0].id,
  });
  expect(screen.getByText(/add or update an expense in Budget/i)).toBeInTheDocument();
  expect(api.from.mock.calls.every(([name]) => name === "vendor_quotes")).toBe(true);
});

it("keeps expired selections visible, suppresses unsafe stored links and clears on decline", async () => {
  const table = openVendors([
    { ...basic, expires_on: "2001-01-01", reference_url: "javascript:bad()" },
  ]);
  expect(await screen.findByText(/Expired/)).toBeInTheDocument();
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Edit quote Bouquets" }));
  fireEvent.change(screen.getByLabelText("Reference link (HTTPS)"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("Status"), { target: { value: "Declined" } });
  fireEvent.click(screen.getByRole("button", { name: "Save quote" }));
  await waitFor(() =>
    expect(table.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "Declined",
        selected: false,
      }),
    ),
  );
  expect(table.eq).toHaveBeenCalledWith("id", "basic");
});

it("warns before deleting a selected quote and targets only that vendor's quote", async () => {
  const table = openVendors([basic]);
  fireEvent.click(await screen.findByRole("button", { name: "Delete quote Bouquets" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("clears your selection");
  expect(table.delete).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(table.delete).toHaveBeenCalledOnce());
  expect(table.eq).toHaveBeenCalledWith("vendor_id", "vendor");
  expect(table.eq).toHaveBeenCalledWith("id", "basic");
});
