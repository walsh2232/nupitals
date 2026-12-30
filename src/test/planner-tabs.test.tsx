import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType } from "react";
import { expect, it, vi } from "vitest";
import { Route } from "@/routes/_authenticated/dashboard.planner";

vi.mock("@tanstack/react-router", async () => {
  const { useState } = await import("react");
  return {
    createFileRoute: () => (options: { component: ComponentType }) => {
      let navigate: (arg: { search: { section: string } }) => void;
      return {
        options,
        useSearch() {
          const [search, setSearch] = useState({ section: "task" });
          navigate = (arg) => setSearch(arg.search);
          return search;
        },
        useNavigate: () => navigate,
      };
    },
  };
});
vi.mock("@tanstack/react-query", () => ({
  queryOptions: (query: unknown) => query,
  useQueryClient: () => ({}),
  useQuery: () => ({ data: [], isSuccess: true }),
  useSuspenseQuery: () => ({ data: { plans: [], payments: [] } }),
}));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: {} }));
vi.mock("@/hooks/use-wedding", () => ({
  useWedding: () => ({ id: "wedding", currency: "EUR", budget_cents: null, wedding_date: null }),
}));

it("keeps keyboard focus on successive Planner tabs while resetting section filters", async () => {
  const Planner = Route.options.component as ComponentType;
  render(<Planner />);
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "old task" } });
  act(() => screen.getByRole("tab", { name: "Checklist" }).focus());
  for (const name of ["Budget", "Vendors", "Day-of timeline"]) {
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByRole("tab", { name, selected: true })).toHaveFocus());
    expect(screen.getByRole("searchbox")).toHaveValue("");
  }
});
