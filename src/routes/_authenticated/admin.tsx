import { Link, Outlet, createFileRoute, redirect, useNavigate, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Heart, LayoutDashboard, LogOut, Mail, Users, type LucideIcon } from "lucide-react";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { adminAccessQuery } from "@/lib/admin-queries";
import { supabase } from "@/integrations/supabase/browser";

export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    const access = await context.queryClient.fetchQuery({ ...adminAccessQuery, staleTime: 0 });
    if (!access.isAdmin) throw redirect({ to: "/dashboard" });
    if (!access.verified) throw redirect({ to: "/admin-verify" });
    return {};
  },
  head: () => ({ meta: [{ title: "Owner admin — Nupitals" }, { name: "robots", content: "noindex" }] }),
  component: AdminLayout,
  errorComponent: AdminError,
  notFoundComponent: () => <div className="p-10 text-center">This admin page doesn't exist.</div>,
});

function AdminError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl">This admin page didn't load</h1>
      <p className="mt-2 text-sm text-muted-foreground">Your information is unchanged. Please try again.</p>
      <Button className="mt-5" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
    </div>
  );
}

const NAV: { to: "/admin" | "/admin/weddings" | "/admin/messages" | "/admin/team"; label: string; icon: LucideIcon; exact?: boolean }[] = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { to: "/admin/weddings", label: "Wedding sites", icon: Heart },
  { to: "/admin/messages", label: "Messages", icon: Mail },
  { to: "/admin/team", label: "Team access", icon: Users },
];

function AdminLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-muted/30">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/admin" aria-label="Admin overview"><Brand /></Link>
            <span className="hidden rounded-full border px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline">Owner admin</span>
          </div>
          <div className="flex items-center gap-1">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link to="/"><ExternalLink aria-hidden="true" /> View product</Link>
            </Button>
            <Button variant="ghost" size="sm" onClick={signOut}><LogOut aria-hidden="true" /> Sign out</Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1440px] lg:grid lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="hidden min-h-[calc(100vh-4rem)] border-r bg-background p-4 lg:block">
          <nav aria-label="Owner admin" className="sticky top-24 space-y-1">
            {NAV.map((item) => (
              <Link key={item.to} to={item.to} activeOptions={{ exact: item.exact ?? false }} className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:text-foreground" activeProps={{ className: "bg-primary text-primary-foreground hover:text-primary-foreground" }}>
                <item.icon className="size-4" aria-hidden="true" /> {item.label}
              </Link>
            ))}
          </nav>
        </aside>

        <div className="min-w-0">
          <nav aria-label="Owner admin" className="flex gap-1 overflow-x-auto border-b bg-background px-3 py-2 lg:hidden">
            {NAV.map((item) => (
              <Link key={item.to} to={item.to} activeOptions={{ exact: item.exact ?? false }} className="flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground" activeProps={{ className: "bg-primary text-primary-foreground hover:text-primary-foreground" }}>
                <item.icon className="size-4" aria-hidden="true" /> {item.label}
              </Link>
            ))}
          </nav>
          <main className="px-4 py-6 sm:px-6 sm:py-8"><Outlet /></main>
        </div>
      </div>
    </div>
  );
}
