import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Brand } from "@/components/Brand";
import { GoogleButton } from "@/components/GoogleButton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSignedIn } from "@/hooks/use-signed-in";
import { supabase } from "@/integrations/supabase/browser";
import { getAdminAccess } from "@/lib/admin.functions";

type Mode = "signin" | "signup" | "forgot";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { mode?: "signup" | "forgot" } =>
    s["mode"] === "signup" || s["mode"] === "forgot" ? { mode: s["mode"] } : {},
  head: () => ({
    meta: [
      { title: "Sign in — Everly" },
      { name: "description", content: "Sign in or create your free Everly account to start your wedding website." },
      { property: "og:title", content: "Sign in — Everly" },
      { property: "og:description", content: "Sign in or create your free Everly account to start your wedding website." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const signedIn = useSignedIn();
  const [mode, setMode] = useState<Mode>(search.mode ?? "signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Once a session exists (password, Google, or a confirmed email link), continue into the app.
  useEffect(() => {
    if (!signedIn || mode === "forgot") return;
    let cancelled = false;
    const invite = window.sessionStorage.getItem("pendingInvite");
    if (invite) {
      window.sessionStorage.removeItem("pendingInvite");
      void navigate({ to: "/invite/$token", params: { token: invite }, replace: true });
      return;
    }
    void getAdminAccess()
      .then(({ isAdmin }) => { if (!cancelled) void navigate({ to: isAdmin ? "/admin" : "/dashboard", replace: true }); })
      .catch(() => {
        if (!cancelled) {
          setNotice("You're signed in, but we couldn't check your account access. Refresh this page to try again.");
        }
      });
    return () => { cancelled = true; };
  }, [signedIn, mode, navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) toast.error(error.message.includes("confirm") ? "Please confirm your email first. Check your inbox for the link." : "That email and password don't match.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
        if (error) toast.error(error.message);
        else if (!data.session) setNotice(`We sent a confirmation link to ${email}. Open it to finish creating your account.`);
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
        if (error) toast.error(error.message);
        else setNotice(`If an account exists for ${email}, a reset link is on its way.`);
      }
    } catch {
      toast.error("We couldn't complete that request. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "signin" ? "Welcome back" : mode === "signup" ? "Start your wedding website" : "Reset your password";

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <Link to="/" aria-label="Everly home">
        <Brand />
      </Link>
      <div className="mt-8 w-full max-w-sm rounded-lg border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-center text-3xl">{title}</h1>
        {mode === "signup" ? <p className="mt-2 text-center text-sm text-muted-foreground">Free to start. Ready in about a minute.</p> : null}

        {notice ? (
          <p className="mt-6 rounded-md bg-secondary p-4 text-sm" role="status">
            {notice}
          </p>
        ) : (
          <>
            {mode !== "forgot" ? (
              <>
                <div className="mt-6">
                  <GoogleButton />
                </div>
                <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="h-px flex-1 bg-border" />
                  or
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            ) : (
              <p className="mt-3 mb-5 text-center text-sm text-muted-foreground">Enter your email and we'll send you a link to choose a new password.</p>
            )}
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              {mode !== "forgot" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <Input id="password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
                  {mode === "signup" ? <p className="text-xs text-muted-foreground">At least 8 characters.</p> : null}
                </div>
              ) : null}
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
              </Button>
            </form>
          </>
        )}

        <div className="mt-6 space-y-2 text-center text-sm">
          {mode === "signin" ? (
            <>
              <button type="button" className="text-muted-foreground underline underline-offset-4" onClick={() => setMode("forgot")}>
                Forgot your password?
              </button>
              <p>
                New here?{" "}
                <button type="button" className="font-medium text-primary underline underline-offset-4" onClick={() => setMode("signup")}>
                  Create an account
                </button>
              </p>
            </>
          ) : (
            <p>
              Already have an account?{" "}
              <button
                type="button"
                className="font-medium text-primary underline underline-offset-4"
                onClick={() => {
                  setMode("signin");
                  setNotice(null);
                }}
              >
                Sign in
              </button>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
