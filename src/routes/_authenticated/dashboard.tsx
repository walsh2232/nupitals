import { Link, Outlet, createFileRoute, redirect, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, LogOut } from "lucide-react";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { supabase } from "@/integrations/supabase/browser";

export const Route = createFileRoute("/_authenticated/dashboard")({
  loader: async ({ context }) => {
    const wedding = await context.queryClient.ensureQueryData(weddingQuery);
    if (!wedding) throw redirect({ to: "/onboarding" });
    return null;
  },
  head: () => ({ meta: [{ title: "My wedding — Nupitals" }, { name: "robots", content: "noindex" }] }),
  component: DashboardLayout,
  errorComponent: DashboardError,
  notFoundComponent: () => <div className="p-10 text-center">Page not found.</div>,
});

function DashboardError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl">This page didn't load</h1>
      <Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>
        Try again
      </Button>
    </div>
  );
}

const NAV = [
  { to: "/dashboard", label: "Overview", exact: true },
  { to: "/dashboard/planner", label: "Planner", exact: false },
  { to: "/dashboard/website", label: "Website", exact: false },
  { to: "/dashboard/guests", label: "Guests", exact: false },
  { to: "/dashboard/events", label: "Events", exact: false },
  { to: "/dashboard/rsvps", label: "RSVPs", exact: false },
  { to: "/dashboard/seating", label: "Seating", exact: false },
  { to: "/dashboard/check-in", label: "Check-in", exact: false },
  { to: "/dashboard/registry", label: "Registry", exact: false },
  { to: "/dashboard/guestbook", label: "Guest posts", exact: false },
  { to: "/dashboard/messages", label: "Invites", exact: false },
  { to: "/dashboard/settings", label: "Settings", exact: false },
] as const;

function DashboardLayout() {
  const wedding = useWedding();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/dashboard" aria-label="Overview" className="shrink-0">
              <Brand />
            </Link>
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">
              {wedding.partner_one} &amp; {wedding.partner_two}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {wedding.published ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/w/$slug" params={{ slug: wedding.slug }} target="_blank">
                  <ExternalLink aria-hidden="true" /> View site
                </Link>
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={signOut}>
              <LogOut aria-hidden="true" /> Sign out
            </Button>
          </div>
        </div>
        <nav aria-label="Wedding planning" className="mx-auto flex max-w-6xl flex-wrap gap-1 px-3 pb-2">
          {NAV.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.exact }}
              className="shrink-0 rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
              activeProps={{ className: "bg-primary text-primary-foreground hover:text-primary-foreground" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
