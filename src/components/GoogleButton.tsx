import { useEffect, useState } from "react";
import { publicConfig } from "@/integrations/supabase/config";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/browser";

export function GoogleButton() {
  const [available, setAvailable] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (import.meta.env["VITE_GOOGLE_OAUTH_ENABLED"] === "false") return;
    const controller = new AbortController();
    async function checkProvider() {
      const { url, key } = publicConfig();
      const response = await fetch(new URL("/auth/v1/settings", url), {
        headers: { apikey: key },
        signal: controller.signal,
        cache: "no-store",
        redirect: "error",
      });
      if (!response.ok) return;
      const settings = await response.json();
      if (!controller.signal.aborted) setAvailable(settings?.external?.google === true);
    }
    void checkProvider().catch(() => { /* Email login remains available offline. */ });
    return () => controller.abort();
  }, []);

  async function onClick() {
    setBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth` },
      });
      if (error || !data.url) throw new Error("Google redirect unavailable");
    } catch {
      setBusy(false);
      toast.error("Google sign-in didn't work. Please try again.");
    }
  }
  if (!available) return null;
  return (
    <>
    <button
      disabled={busy}
      type="button"
      onClick={onClick}
      className="mt-6 inline-flex h-10 w-full cursor-pointer items-center justify-center gap-[10px] rounded-md border border-google-border bg-google-bg px-3 text-sm font-medium text-google-fg transition-colors hover:bg-google-hover"
    >
      <svg aria-hidden="true" width="18" height="18" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
        <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
      </svg>
      {busy ? "Opening Google…" : "Continue with Google"}
    </button>
    <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" />
      or
      <span className="h-px flex-1 bg-border" />
    </div>
    </>
  );
}
