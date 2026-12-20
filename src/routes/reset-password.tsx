import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/browser";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — Nupitals" },
      { name: "description", content: "Choose a new password for your Nupitals account." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Choose a new password — Nupitals" },
      { property: "og:description", content: "Choose a new password for your Nupitals account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

type ResetState = "checking" | "ready" | "invalid" | "unavailable";

function ResetPassword() {
  const navigate = useNavigate();
  const [state, setState] = useState<ResetState>("checking");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const finish = (next: ResetState) => { if (active) setState(next); };

    async function checkLink() {
      const url = new URL(window.location.href);
      const fragment = new URLSearchParams(url.hash.slice(1));
      if ([url.searchParams, fragment].some((params) =>
        ["error", "error_code", "error_description"].some((key) => params.has(key)),
      )) {
        finish("invalid");
        return;
      }

      try {
        // Wait for the SDK to process the callback before trusting the session.
        // On a failed callback it can still retain an existing visitor's session.
        const { error: callbackError } = await supabase.auth.initialize();
        if (callbackError) {
          finish("invalid");
          return;
        }
        const { data, error } = await supabase.auth.getSession();
        finish(error ? "unavailable" : data.session ? "ready" : "invalid");
      } catch {
        finish("unavailable");
      }
    }

    void checkLink();
    return () => { active = false; };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (state !== "ready" || busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Your password has been changed.");
      void navigate({ to: "/auth", replace: true });
    } catch {
      toast.error("We couldn't save your password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" aria-label="Nupitals home">
        <Brand />
      </Link>
      <div className="mt-8 w-full max-w-sm rounded-lg border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-center text-3xl">Choose a new password</h1>
        {state === "checking" ? (
          <p role="status" className="mt-6 text-center text-sm text-muted-foreground">
            Checking your reset link…
          </p>
        ) : state !== "ready" ? (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            {state === "invalid"
              ? "This reset link is invalid, expired or already used."
              : "We couldn't check your reset link. Refresh to try again, or request a new link."}{" "}
            <Link to="/auth" search={{ mode: "forgot" }} className="text-primary underline underline-offset-4">
              Request a new reset link
            </Link>
            .
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Saving…" : "Save password"}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
