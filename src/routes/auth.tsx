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
      { title: "Sign in — Nupitals" },
      { name: "description", content: "Sign in or create your free Nupitals account to start your wedding website." },
      { property: "og:title", content: "Sign in — Nupitals" },
      { property: "og:description", content: "Sign in or create your free Nupitals account to start your wedding website." },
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
  const mode: Mode = search.mode ?? "signin";
  useEffect(() => { setNotice(null); setPassword(""); setCanResend(false); }, [mode]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [canResend, setCanResend] = useState(false);
  const [callbackFailed, setCallbackFailed] = useState<boolean | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const hash = new URLSearchParams(url.hash.slice(1));
    const failed = [url.searchParams, hash].some(params => params.has("error") || params.has("error_code"));
    setCallbackFailed(failed);
    if (!failed) return;
    for (const name of ["error", "error_code", "error_description"]) url.searchParams.delete(name);
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, []);

  async function resend() {
    setBusy(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth` },
      });
      if (error) throw error;
      setCanResend(false);
      setNotice("If your account still needs confirmation, check your inbox for a new link.");
    } catch {
      toast.error("Couldn't resend the link. Wait a minute and try again.");
    } finally {
      setBusy(false);
    }
  }

  // Once a session exists (password, Google, or a confirmed email link), continue into the app.
  useEffect(() => {
    if (callbackFailed !== false || !signedIn || mode === "forgot") return;
    let cancelled = false;
    const invite = window.sessionStorage.getItem("pendingInvite");
    if (invite) {
      window.sessionStorage.removeItem("pendingInvite");
      void navigate({ to: "/invite/$token", params: { token: invite }, replace: true });
      return;
    }
    void getAdminAccess()
      .then(({ isAdmin, verified }) => { if (!cancelled) void navigate({ to: isAdmin ? (verified ? "/admin" : "/admin-verify") : "/dashboard", replace: true }); })
      .catch(() => {
        if (!cancelled) {
          setNotice("You're signed in, but we couldn't check your account access. Refresh this page to try again.");
        }
      });
    return () => { cancelled = true; };
  }, [signedIn, mode, navigate, callbackFailed]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (!error) setCallbackFailed(false);
        else if (error.code === "email_not_confirmed") {
          setCanResend(true);
          setNotice("Please confirm your email first. Check your inbox for the link.");
        } else toast.error("That email and password don't match.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth` } });
        if (error) toast.error(error.message);
        else if (!data.session) {
          setCanResend(true);
          setNotice(`Check ${email} for a confirmation link to finish creating your account.`);
        } else setCallbackFailed(false);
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
      <Link to="/" aria-label="Nupitals home">
        <Brand />
      </Link>
      <div className="mt-8 w-full max-w-sm rounded-lg border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-center text-3xl">{title}</h1>
        {mode === "signup" ? <p className="mt-2 text-center text-sm text-muted-foreground">Free to start. Ready in about a minute.</p> : null}

        {callbackFailed && (
          <p role="alert" className="mt-4 text-sm">Sign-in didn't finish. Try again or request a new confirmation link by signing in with your email and password.</p>
        )}
        {notice ? (
          <>
          <p className="mt-6 rounded-md bg-secondary p-4 text-sm" role="status">
            {notice}
          </p>
          {canResend && (
            <Button type="button" variant="outline" className="mt-3 w-full" disabled={busy} onClick={resend}>
              Resend confirmation link
            </Button>
          )}
          </>
        ) : (
          <>
            {mode !== "forgot" ? (
              <GoogleButton />
            ) : (
              <p className="mt-3 mb-5 text-center text-sm text-muted-foreground">Enter your email and we'll send you a link to choose a new password.</p>
            )}
            <form onSubmit={onSubmit} className="mt-5 space-y-4">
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
              <Button type="submit" className="w-full" disabled={busy || signedIn === null}>
                {busy ? "One moment…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
              </Button>
            </form>
          </>
        )}

        <div className="mt-6 space-y-2 text-center text-sm">
          {mode === "signin" ? (
            <>
              <Link to="/auth" search={{ mode: "forgot" }} className="text-muted-foreground underline underline-offset-4">Forgot your password?</Link>
              <p>
                New here?{" "}
                <Link to="/auth" search={{ mode: "signup" }} className="font-medium text-primary underline underline-offset-4">Create an account</Link>
              </p>
            </>
          ) : (
            <p>
              Already have an account?{" "}
              <Link to="/auth" search={{}} className="font-medium text-primary underline underline-offset-4">Sign in</Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
