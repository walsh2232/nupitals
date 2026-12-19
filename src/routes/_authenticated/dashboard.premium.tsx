import { createFileRoute, redirect } from "@tanstack/react-router";

// Preserve old bookmarks without presenting an upgrade screen.
export const Route = createFileRoute("/_authenticated/dashboard/premium")({
  beforeLoad: () => { throw redirect({ to: "/dashboard", replace: true }); },
});
