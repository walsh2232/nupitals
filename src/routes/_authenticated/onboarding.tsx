import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { weddingQuery } from "@/hooks/use-wedding";
import { supabase } from "@/integrations/supabase/browser";
import { isValidSlug, suggestSlug } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/onboarding")({
  loader: async ({ context }) => {
    const wedding = await context.queryClient.fetchQuery(weddingQuery);
    if (wedding) throw redirect({ to: "/dashboard/website" });
    return null;
  },
  head: () => ({ meta: [
    { title: "Welcome — Nupitals" },
    { name: "description", content: "Set up your wedding website in about a minute." },
    { property: "og:title", content: "Welcome — Nupitals" },
    { property: "og:description", content: "Set up your wedding website in about a minute." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  errorComponent: () => <div className="p-10 text-center">We couldn't load the welcome page. Please refresh and try again.</div>,
  notFoundComponent: () => <div className="p-10 text-center">Page not found.</div>,
  component: Onboarding,
});

function Onboarding() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [one, setOne] = useState("");
  const [two, setTwo] = useState("");
  const [date, setDate] = useState("");
  const [undecided, setUndecided] = useState(false);
  const [location, setLocation] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!slugEdited) setSlug(suggestSlug(one, two));
  }, [one, two, slugEdited]);

  const valid = isValidSlug(slug);
  useEffect(() => {
    setAvailable(null);
    if (!valid) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const { data } = await supabase.rpc("slug_available", { _slug: slug });
      if (!cancelled) setAvailable(data ?? null);
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [slug, valid]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!valid) {
      toast.error("Please choose a web address using lowercase letters, numbers and hyphens.");
      return;
    }
    setBusy(true);
    // Generated RPC types omit nullable arguments; SQL accepts null for an undecided date.
    const args = { _slug: slug, _partner_one: one, _partner_two: two, _location: location, _wedding_date: undecided || !date ? (null as unknown as string) : date };
    const { error } = await supabase.rpc("create_wedding", args);
    setBusy(false);
    if (error) {
      toast.error(error.message.includes("slug_taken") ? "That web address is taken. Please try another." : "We couldn't create your site. Please try again.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey });
    void navigate({ to: "/dashboard/website" });
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-background px-4 py-10">
      <Brand />
      <div className="mt-8 w-full max-w-md rounded-lg border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-center text-4xl">Congratulations!</h1>
        <p className="mt-2 text-center text-muted-foreground">Tell us a little about your wedding and we'll set up your website.</p>
        <form onSubmit={onSubmit} className="mt-8 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="one">Your first name</Label>
              <Input id="one" required value={one} onChange={(e) => setOne(e.target.value)} autoComplete="given-name" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="two">Your partner's first name</Label>
              <Input id="two" required value={two} onChange={(e) => setTwo(e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="date">Wedding date</Label>
            <Input id="date" type="date" value={date} disabled={undecided} required={!undecided} onChange={(e) => setDate(e.target.value)} />
            <label className="flex items-center gap-2 pt-1 text-sm text-muted-foreground">
              <Checkbox checked={undecided} onCheckedChange={(v) => setUndecided(v === true)} />
              We haven't decided yet
            </label>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="location">Where (optional)</Label>
            <Input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City or venue" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="slug">Your web address</Label>
            <div className="flex items-center rounded-md border border-input bg-background focus-within:ring-1 focus-within:ring-ring">
              <span className="shrink-0 pl-3 text-sm text-muted-foreground">/w/</span>
              <input
                id="slug"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEdited(true);
                  setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                }}
                className="h-9 min-w-0 flex-1 bg-transparent px-1 text-sm outline-hidden"
              />
            </div>
            <p className="text-xs text-muted-foreground" role="status">
              {slug === "" ? "Lowercase letters, numbers and hyphens." : !valid ? "Use 3-50 lowercase letters, numbers and single hyphens." : available === false ? "That address is taken. Try another." : available ? "This address is available." : "Checking…"}
            </p>
          </div>
          <Button type="submit" className="w-full" size="lg" disabled={busy || available === false}>
            {busy ? "Creating your site…" : "Create my wedding website"}
          </Button>
        </form>
      </div>
    </div>
  );
}
