import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/session";
import type { Database } from "@/integrations/supabase/types";
import { cancelWeddingPlan, loadBillingState, refreshWeddingPlan, startCheckout } from "./billing.server";

const input = (d: unknown) => z.object({ weddingId: z.string().uuid() }).parse(d);

/** Row-level security only returns the wedding to its own couple, so this proves the caller may manage its plan. */
async function ownWedding(supabase: SupabaseClient<Database>, weddingId: string) {
  const { data } = await supabase.from("weddings").select("id,partner_one,partner_two").eq("id", weddingId).maybeSingle();
  if (!data) throw new Error("Wedding not found");
  return data;
}

export const getBillingState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    await ownWedding(context.supabase, data.weddingId);
    return loadBillingState(data.weddingId);
  });

export const startPremiumCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    const wedding = await ownWedding(context.supabase, data.weddingId);
    const email = typeof context.claims["email"] === "string" ? context.claims["email"] : "";
    if (!email) return { status: "disabled" as const };
    const origin = new URL(getRequest().url).origin;
    return startCheckout({ weddingId: wedding.id, email, fullName: `${wedding.partner_one} & ${wedding.partner_two}`, redirectUrl: `${origin}/dashboard/premium?checkout=done` });
  });

export const refreshPremium = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    await ownWedding(context.supabase, data.weddingId);
    await refreshWeddingPlan(data.weddingId);
    return loadBillingState(data.weddingId);
  });

export const cancelPremium = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(input)
  .handler(async ({ data, context }) => {
    await ownWedding(context.supabase, data.weddingId);
    return cancelWeddingPlan(data.weddingId);
  });
