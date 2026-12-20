import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/browser";
import { getAdminAccess } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin-verify")({
  beforeLoad: async () => {
    const access = await getAdminAccess();
    if (!access.isAdmin) throw redirect({ to: "/dashboard" });
    if (access.verified) throw redirect({ to: "/admin" });
  },
  loader: async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) throw error;
    return data.totp.map(({ id, friendly_name }) => ({ id, name: friendly_name }));
  },
  head: () => ({ meta: [{ title: "Verify administrator — Nupitals" }, { name: "robots", content: "noindex" }] }),
  component: VerifyAdmin,
});

function VerifyAdmin() {
  const factors = Route.useLoaderData();
  const [factorId, setFactorId] = useState(factors[0]?.id ?? "");
  const [setup, setSetup] = useState<{ qr_code: string; secret: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enroll() {
    setBusy(true);
    setError("");
    try {
      const { data: current, error: listError } = await supabase.auth.mfa.listFactors();
      if (listError || current.totp.length) throw new Error();
      for (const factor of current.all) {
        if (factor.status === "unverified" && factor.factor_type === "totp" && factor.friendly_name === "Nupitals Admin") {
          const result = await supabase.auth.mfa.unenroll({ factorId: factor.id });
          if (result.error) throw result.error;
        }
      }
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "Nupitals", friendlyName: "Nupitals Admin" });
      if (error) throw error;
      setFactorId(data.id);
      setSetup({ qr_code: data.totp.qr_code, secret: data.totp.secret });
    } catch {
      setError("Setup couldn't start. Refresh this page and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code") ?? "").trim();
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
      if (error) throw error;
      setSetup(null);
      if (!(await getAdminAccess()).verified) {
        setError("Verification could not be confirmed. Sign out and sign in again.");
        return;
      }
      window.location.replace("/admin");
    } catch {
      setError("We couldn't verify that code. Try a fresh six-digit code and check your device clock.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Brand />
      <section className="mt-8 space-y-5 rounded-xl border bg-card p-6 shadow-soft">
        <h1 className="text-3xl">{factors.length ? "Verify your identity" : "Set up your authenticator"}</h1>
        {!factors.length && !setup && (
          <>
            <p>Admin access requires a code from your authenticator app each time you sign in.</p>
            <Button onClick={enroll} disabled={busy}>Set up authenticator</Button>
          </>
        )}
        {setup && (
          <>
            <p>In Authenticator, add an account and scan this QR code. Keep the code and setup key private.</p>
            <img src={setup.qr_code} width={200} height={200} className="mx-auto bg-white p-2" alt="QR code for Nupitals administrator setup" />
            <details>
              <summary className="cursor-pointer">Using this phone? Show manual key</summary>
              <p className="mt-3 text-sm">Enter this key in your app as a time-based account named Nupitals. Return here without refreshing.</p>
              <code className="mt-2 block select-all break-all rounded bg-muted p-3">{setup.secret}</code>
            </details>
          </>
        )}
        {factorId && (
          <form className="space-y-4" onSubmit={verify}>
            {factors.length > 1 && (
              <select aria-label="Authenticator" value={factorId} onChange={(event) => setFactorId(event.target.value)}>
                {factors.map((factor, i) => <option key={factor.id} value={factor.id}>{factor.name ?? "Authenticator " + (i + 1)}</option>)}
              </select>
            )}
            <label className="block">Authenticator code
              <Input name="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required />
            </label>
            <Button className="w-full" type="submit" disabled={busy}>Verify and continue</Button>
          </form>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button variant="ghost" disabled={busy} onClick={async () => {
          await supabase.auth.signOut({ scope: "local" });
          window.location.replace("/auth");
        }}>Sign out</Button>
      </section>
    </main>
  );
}
