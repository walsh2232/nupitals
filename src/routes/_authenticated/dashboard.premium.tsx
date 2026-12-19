import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Button } from "@/components/ui/button";
import { premiumQuery, usePremium, useWedding } from "@/hooks/use-wedding";
import { PREMIUM_PRICE } from "@/lib/billing-rules";
import { cancelPremium, getBillingState, refreshPremium, startPremiumCheckout } from "@/lib/billing.functions";
import { FREE_FEATURES, PREMIUM_FEATURES } from "@/lib/plans";

export const Route = createFileRoute("/_authenticated/dashboard/premium")({
  // checkout=done is where the payment page sends the couple back to.
  validateSearch: (s: Record<string, unknown>): { checkout?: string } => (s["checkout"] === "done" ? { checkout: "done" } : {}),
  head: () => ({ meta: [
    { title: "Premium — Nupitals" },
    { name: "description", content: "See what Premium adds to your wedding website." },
    { property: "og:title", content: "Premium — Nupitals" },
    { property: "og:description", content: "See what Premium adds to your wedding website." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PremiumPage,
});

function PremiumPage() {
  const wedding = useWedding();
  const premium = usePremium(wedding.id);
  const { checkout } = Route.useSearch();
  const queryClient = useQueryClient();
  const getState = useServerFn(getBillingState);
  const refresh = useServerFn(refreshPremium);
  const start = useServerFn(startPremiumCheckout);
  const cancel = useServerFn(cancelPremium);
  const [busy, setBusy] = useState(false);

  const { data: billing } = useQuery({
    queryKey: ["billing", wedding.id, checkout ?? ""],
    queryFn: () => (checkout === "done" ? refresh({ data: { weddingId: wedding.id } }) : getState({ data: { weddingId: wedding.id } })),
  });

  // The plan may have just changed at the payment provider; keep the rest of the dashboard in step.
  useEffect(() => {
    if (billing && billing.premium !== premium) void queryClient.invalidateQueries({ queryKey: premiumQuery(wedding.id).queryKey });
  }, [billing, premium, queryClient, wedding.id]);

  async function upgrade() {
    setBusy(true);
    try {
      const result = await start({ data: { weddingId: wedding.id } });
      if (result.status === "redirect") {
        window.location.assign(result.url);
        return;
      }
      if (result.status === "already_premium") await queryClient.invalidateQueries({ queryKey: premiumQuery(wedding.id).queryKey });
      else toast.error("Online payment isn't available yet.");
    } catch {
      toast.error("We couldn't open the payment page. Please try again.");
    }
    setBusy(false);
  }

  async function stop() {
    setBusy(true);
    try {
      const result = await cancel({ data: { weddingId: wedding.id } });
      await Promise.all([queryClient.invalidateQueries({ queryKey: ["billing", wedding.id] }), queryClient.invalidateQueries({ queryKey: premiumQuery(wedding.id).queryKey })]);
      if (result.ok) toast.success("Premium is cancelled");
      else toast.error("We couldn't cancel Premium. Please try again.");
    } catch {
      toast.error("We couldn't cancel Premium. Please try again.");
    }
    setBusy(false);
  }

  const paid = billing?.source === "purchase" && billing.premium;

  return (
    <div className="space-y-8">
      <h1 className="text-4xl">Premium</h1>

      <section className="rounded-lg border bg-card p-6" aria-label="Your plan">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div>
            <p className="text-xs tracking-[0.15em] uppercase text-muted-foreground">Your plan</p>
            <p className="mt-1 flex items-center gap-2 font-display text-4xl">
              {premium ? <Sparkles className="size-6 text-primary" aria-hidden="true" /> : null}
              {premium ? "Premium" : "Free"}
            </p>
            <p className="mt-2 text-sm text-muted-foreground" role="status">
              {premium
                ? paid
                  ? `${PREMIUM_PRICE.label} per ${PREMIUM_PRICE.period}, renewing until you cancel.${billing?.status === "overdue" ? " Your last payment didn't go through; we're trying again." : ""}`
                  : "Premium is on for your wedding, with our compliments."
                : billing?.status === "pending" && checkout === "done"
                  ? "Your payment hasn't come through yet. Reload this page in a minute."
                  : `Your website, guest list and RSVPs are free. Premium is ${PREMIUM_PRICE.label} per ${PREMIUM_PRICE.period}.`}
            </p>
          </div>
          {premium ? (
            paid && billing?.checkoutEnabled ? (
              <ConfirmDelete title="Cancel Premium?" description="Your site goes back to a free design and the Nupitals line returns. Nothing is deleted." actionLabel="Cancel Premium" onConfirm={() => void stop()}>
                <Button variant="outline" disabled={busy}>
                  Cancel Premium
                </Button>
              </ConfirmDelete>
            ) : null
          ) : billing?.checkoutEnabled ? (
            <Button size="lg" onClick={() => void upgrade()} disabled={busy}>
              {busy ? "Opening payment…" : `Upgrade for ${PREMIUM_PRICE.label} per ${PREMIUM_PRICE.period}`}
            </Button>
          ) : (
            <div className="sm:text-right">
              <Button size="lg" disabled>
                Upgrade for {PREMIUM_PRICE.label} per {PREMIUM_PRICE.period}
              </Button>
              <p className="mt-2 text-xs text-muted-foreground">Online payment isn't open yet.</p>
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border bg-card p-6">
          <h2 className="text-2xl">Premium adds</h2>
          <ul className="mt-4 space-y-4 text-sm">
            {PREMIUM_FEATURES.map((f) => (
              <li key={f.title} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                <Check className="mt-0.5 size-4 text-primary" aria-hidden="true" />
                <span>
                  <span className="block font-medium">{f.title}</span>
                  <span className="block text-muted-foreground">{f.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-lg border bg-card p-6">
          <h2 className="text-2xl">Always free</h2>
          <ul className="mt-4 space-y-3 text-sm">
            {FREE_FEATURES.map((f) => (
              <li key={f} className="grid grid-cols-[auto_minmax(0,1fr)] gap-2">
                <Check className="mt-0.5 size-4 text-muted-foreground" aria-hidden="true" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
