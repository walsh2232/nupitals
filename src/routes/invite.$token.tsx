import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { useSignedIn } from "@/hooks/use-signed-in";
import { supabase } from "@/integrations/supabase/browser";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({
    meta: [
      { title: "Join your wedding — Nupitals" },
      { name: "description", content: "Accept your partner's invitation to plan your wedding together on Nupitals." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Join your wedding — Nupitals" },
      { property: "og:description", content: "Accept your partner's invitation to plan your wedding together on Nupitals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InvitePage,
});

function InvitePage() {
  const { token } = Route.useParams();
  const signedIn = useSignedIn();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function accept() {
    setBusy(true);
    setError(null);
    const { error: e } = await supabase.rpc("accept_wedding_invite", { _token: token });
    setBusy(false);
    if (e) {
      setError("This invitation link is no longer valid. Ask your partner to send a new one.");
      return;
    }
    await queryClient.invalidateQueries();
    void navigate({ to: "/dashboard", replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10 text-center">
      <Link to="/" aria-label="Nupitals home">
        <Brand />
      </Link>
      <div className="mt-8 w-full max-w-sm rounded-lg border bg-card p-6 shadow-soft sm:p-8">
        <h1 className="text-3xl">Plan your wedding together</h1>
        <p className="mt-3 text-sm text-muted-foreground">Your partner invited you to manage your wedding website, guest list and RSVPs with them.</p>
        {error ? (
          <p className="mt-4 text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}
        {signedIn ? (
          <Button className="mt-6 w-full" onClick={accept} disabled={busy}>
            {busy ? "Joining…" : "Join wedding"}
          </Button>
        ) : (
          <Button asChild className="mt-6 w-full">
            <Link to="/auth" search={{ mode: "signup" }} onClick={() => window.sessionStorage.setItem("pendingInvite", token)}>
              Sign up to join
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
