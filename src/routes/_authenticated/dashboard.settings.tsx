import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { supabase } from "@/integrations/supabase/browser";
import { setGuestPassword } from "@/lib/public-site.functions";
import { isValidSlug } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/settings")({
  head: () => ({ meta: [
    { title: "Settings — Nupitals" },
    { name: "description", content: "Manage your wedding details, privacy and partner invitation." },
    { property: "og:title", content: "Settings — Nupitals" },
    { property: "og:description", content: "Manage your wedding details, privacy and partner invitation." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: SettingsPage,
});

const PRIVACY = [
  { id: "public", label: "Public", hint: "Anyone with the address can see your site, and it can appear in search results." },
  { id: "hidden", label: "Hidden from search", hint: "Anyone with the address can see it, but search engines are asked not to list it." },
  { id: "password", label: "Guest password", hint: "Visitors enter a password you share with guests. Personal RSVP links still work." },
] as const;

function SettingsPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const savePassword = useServerFn(setGuestPassword);
  const [one, setOne] = useState(wedding.partner_one);
  const [two, setTwo] = useState(wedding.partner_two);
  const [date, setDate] = useState(wedding.wedding_date ?? "");
  const [location, setLocation] = useState(wedding.location);
  const [slug, setSlug] = useState(wedding.slug);
  const [privacy, setPrivacy] = useState(wedding.privacy);
  const [password, setPassword] = useState("");
  const [partnerEmail, setPartnerEmail] = useState("");
  const refreshWedding = () => queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey });

  const invites = useQuery({
    queryKey: ["wedding-invites", wedding.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("wedding_invites").select("*").eq("wedding_id", wedding.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  async function saveDetails(e: FormEvent) {
    e.preventDefault();
    if (!isValidSlug(slug)) {
      toast.error("The web address needs 3-50 lowercase letters, numbers and single hyphens.");
      return;
    }
    const { error } = await supabase
      .from("weddings")
      .update({ partner_one: one.trim(), partner_two: two.trim(), wedding_date: date || null, location: location.trim(), slug })
      .eq("id", wedding.id);
    if (error) {
      toast.error(error.code === "23505" ? "That web address is taken. Please try another." : "We couldn't save your details.");
      return;
    }
    await refreshWedding();
    toast.success("Details saved");
  }

  async function savePrivacy(e: FormEvent) {
    e.preventDefault();
    if (privacy === "password" && !password.trim() && !wedding.guest_password_hash) {
      toast.error("Choose a guest password first.");
      return;
    }
    if (privacy === "password" && password.trim()) {
      const res = await savePassword({ data: { weddingId: wedding.id, password } });
      if (!res.ok) {
        toast.error("We couldn't save the password.");
        return;
      }
    }
    const { error } = await supabase.from("weddings").update({ privacy }).eq("id", wedding.id);
    if (error) {
      toast.error("We couldn't save your privacy choice.");
      return;
    }
    setPassword("");
    await refreshWedding();
    toast.success("Privacy saved");
  }

  async function invitePartner(e: FormEvent) {
    e.preventDefault();
    const { data, error } = await supabase.from("wedding_invites").insert({ wedding_id: wedding.id, email: partnerEmail.trim() }).select("token").single();
    if (error) {
      toast.error("We couldn't create the invitation.");
      return;
    }
    setPartnerEmail("");
    await invites.refetch();
    void navigator.clipboard.writeText(`${window.location.origin}/invite/${data.token}`);
    toast.success("Invitation link copied. Send it to your partner.");
  }

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-4xl">Settings</h1>

      <form onSubmit={saveDetails} className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="text-2xl">Wedding details</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="s-one">First name</Label>
            <Input id="s-one" required value={one} onChange={(e) => setOne(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="s-two">Partner's first name</Label>
            <Input id="s-two" required value={two} onChange={(e) => setTwo(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="s-date">Wedding date</Label>
            <Input id="s-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="s-location">Location</Label>
            <Input id="s-location" value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="s-slug">Web address</Label>
          <div className="flex items-center rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
            <span className="shrink-0 pl-3 text-sm text-muted-foreground">/w/</span>
            <input id="s-slug" required value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} className="h-9 min-w-0 flex-1 bg-transparent px-1 text-sm outline-hidden" />
          </div>
          <p className="text-xs text-muted-foreground">Changing this breaks links you've already shared.</p>
        </div>
        <Button type="submit">Save details</Button>
      </form>

      <form onSubmit={savePrivacy} className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="text-2xl">Privacy</h2>
        <div role="radiogroup" aria-label="Who can see your site" className="space-y-2">
          {PRIVACY.map((p) => (
            <label key={p.id} className={`flex cursor-pointer gap-3 rounded-md border p-3 ${privacy === p.id ? "border-primary ring-1 ring-primary" : ""}`}>
              <input type="radio" name="privacy" className="mt-1 accent-primary" checked={privacy === p.id} onChange={() => setPrivacy(p.id)} />
              <span>
                <span className="block text-sm font-medium">{p.label}</span>
                <span className="block text-sm text-muted-foreground">{p.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {privacy === "password" ? (
          <div className="space-y-1">
            <Label htmlFor="s-password">{wedding.guest_password_hash ? "New guest password (leave empty to keep the current one)" : "Guest password"}</Label>
            <Input id="s-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          </div>
        ) : null}
        <Button type="submit">Save privacy</Button>
      </form>

      <section className="space-y-4 rounded-lg border bg-card p-4">
        <h2 className="text-2xl">Plan together</h2>
        <p className="text-sm text-muted-foreground">Invite your partner to manage the wedding with you. You'll get a link to send them.</p>
        <form onSubmit={invitePartner} className="flex items-end gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <Label htmlFor="s-partner">Partner's email</Label>
            <Input id="s-partner" type="email" required value={partnerEmail} onChange={(e) => setPartnerEmail(e.target.value)} />
          </div>
          <Button type="submit">Create invite link</Button>
        </form>
        <ul className="divide-y text-sm">
          {(invites.data ?? []).map((inv) => (
            <li key={inv.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
              <span className="min-w-0">
                <span className="block truncate">{inv.email}</span>
                <span className="text-xs text-muted-foreground">{inv.accepted_at ? "Joined" : "Waiting for them to join"}</span>
              </span>
              {!inv.accepted_at ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void navigator.clipboard.writeText(`${window.location.origin}/invite/${inv.token}`);
                    toast.success("Invitation link copied");
                  }}
                >
                  <Copy aria-hidden="true" /> Copy link
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
