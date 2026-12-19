import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ShieldCheck, UserPlus, UserX } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { grantAdminAccess, revokeAdminAccess } from "@/lib/admin.functions";
import { adminTeamQuery } from "@/lib/admin-queries";

export const Route = createFileRoute("/_authenticated/admin/team")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminTeamQuery),
  head: () => ({ meta: [
    { title: "Team access — Nupitals Admin" },
    { name: "description", content: "Manage which Nupitals accounts can access the owner admin dashboard." },
    { property: "og:title", content: "Team access — Nupitals Admin" },
    { property: "og:description", content: "Manage which Nupitals accounts can access the owner admin dashboard." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AdminTeam,
});

function AdminTeam() {
  const { data } = useSuspenseQuery(adminTeamQuery);
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  async function grant(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await grantAdminAccess({ data: { email } });
      if (!result.ok) { toast.error(result.error); return; }
      setEmail("");
      await queryClient.invalidateQueries({ queryKey: adminTeamQuery.queryKey });
      toast.success("Admin access granted");
    } catch { toast.error("We couldn't grant access. Please try again."); }
    finally { setBusy(false); }
  }

  async function revoke(userId: string) {
    try {
      const result = await revokeAdminAccess({ data: { userId } });
      if (!result.ok) { toast.error(result.error); return; }
      await queryClient.invalidateQueries({ queryKey: adminTeamQuery.queryKey });
      toast.success("Admin access removed");
    } catch { toast.error("We couldn't remove access. Please try again."); }
  }

  return (
    <div className="space-y-6">
      <div><h1 className="text-4xl sm:text-5xl">Team access</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Choose which existing Nupitals accounts can manage the platform. Admin access includes every wedding summary and staff control.</p></div>
      <section className="rounded-lg border bg-card p-5">
        <div className="flex items-center gap-3"><UserPlus className="size-5 text-primary" aria-hidden="true" /><div><h2 className="text-2xl">Add an admin</h2><p className="text-sm text-muted-foreground">They must create their own Nupitals account first.</p></div></div>
        <form onSubmit={grant} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end"><div className="flex-1 space-y-1"><Label htmlFor="admin-email">Account email</Label><Input id="admin-email" type="email" required autoComplete="off" placeholder="staff@example.com" value={email} onChange={(event) => setEmail(event.target.value)} /></div><Button type="submit" disabled={busy}>{busy ? "Granting…" : "Grant admin access"}</Button></form>
        <p className="mt-3 text-xs text-muted-foreground">No invitation email is sent. Their admin access starts the next time they open the admin area.</p>
      </section>
      <section className="rounded-lg border bg-card">
        <div className="flex items-center gap-3 border-b p-5"><ShieldCheck className="size-5 text-primary" aria-hidden="true" /><div><h2 className="text-2xl">Current admins</h2><p className="text-sm text-muted-foreground">{data.admins.length} {data.admins.length === 1 ? "person has" : "people have"} platform-wide access</p></div></div>
        <ul className="divide-y">
          {data.admins.map((admin) => (
            <li key={admin.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="truncate font-medium">{admin.email}</p>{admin.id === data.currentUserId ? <Badge>You</Badge> : null}</div><p className="mt-1 text-xs text-muted-foreground">Admin since {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(admin.grantedAt))}</p></div>{admin.id !== data.currentUserId ? <ConfirmDelete title="Remove admin access?" description={`${admin.email} will no longer be able to open the owner dashboard. Their Nupitals account and any wedding sites will not be deleted.`} actionLabel="Remove access" onConfirm={() => void revoke(admin.id)}><Button variant="outline" size="sm"><UserX aria-hidden="true" /> Remove access</Button></ConfirmDelete> : <span className="text-xs text-muted-foreground">Your access is protected</span>}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
