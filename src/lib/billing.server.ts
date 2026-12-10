// Server-only: Premium billing through the Revolut Merchant API (Subscriptions).
// Checkout is switched off unless REVOLUT_CHECKOUT_ENABLED is "true" and the keys are set; see docs/revolut-payments.md.
import { supabaseAdmin } from "@/integrations/supabase/admin.server";
import { isPremiumStatus, planStatusFromProvider, type PlanStatus } from "./billing-rules";

const API_VERSION = "2026-04-20";

interface BillingConfig {
  key: string;
  variationId: string;
  base: string;
}

export function billingConfig(): BillingConfig | null {
  if (process.env["REVOLUT_CHECKOUT_ENABLED"] !== "true") return null;
  const key = process.env["REVOLUT_MERCHANT_SECRET_KEY"];
  const variationId = process.env["REVOLUT_PREMIUM_VARIATION_ID"];
  if (!key || !variationId) return null;
  const base = process.env["REVOLUT_ENVIRONMENT"] === "live" ? "https://merchant.revolut.com" : "https://sandbox-merchant.revolut.com";
  return { key, variationId, base };
}

async function revolut(config: BillingConfig, method: "GET" | "POST", path: string, body?: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(`${config.base}${path}`, {
    method,
    headers: { Authorization: `Bearer ${config.key}`, "Revolut-Api-Version": API_VERSION, "Content-Type": "application/json", Accept: "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    console.error(`Revolut ${method} ${path} failed with ${res.status}`);
    throw new Error("The payment provider did not accept the request.");
  }
  if (res.status === 204) return {};
  return (await res.json()) as Record<string, unknown>;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

export interface BillingState {
  checkoutEnabled: boolean;
  premium: boolean;
  status: PlanStatus | null;
  source: "purchase" | "gift" | null;
}

export async function loadBillingState(weddingId: string): Promise<BillingState> {
  const { data } = await supabaseAdmin.from("wedding_plans").select("status,source").eq("wedding_id", weddingId).maybeSingle();
  return {
    checkoutEnabled: billingConfig() !== null,
    premium: isPremiumStatus(data?.status),
    status: data ? planStatusFromProvider(data.status) : null,
    source: data ? (data.source === "gift" ? "gift" : "purchase") : null,
  };
}

export type CheckoutResult = { status: "disabled" } | { status: "already_premium" } | { status: "redirect"; url: string };

/** Creates the customer and a pending subscription, and returns Revolut's hosted checkout page for the first payment. */
export async function startCheckout(input: { weddingId: string; email: string; fullName: string; redirectUrl: string }): Promise<CheckoutResult> {
  const config = billingConfig();
  if (!config) return { status: "disabled" };
  const { data: existing } = await supabaseAdmin.from("wedding_plans").select("status,provider_customer_id").eq("wedding_id", input.weddingId).maybeSingle();
  if (isPremiumStatus(existing?.status)) return { status: "already_premium" };

  let customerId = existing?.provider_customer_id ?? null;
  if (!customerId) {
    const customer = await revolut(config, "POST", "/api/customers", { full_name: input.fullName, email: input.email });
    customerId = text(customer["id"]);
  }
  if (!customerId) throw new Error("The payment provider did not return a customer.");

  const subscription = await revolut(config, "POST", "/api/subscriptions", {
    plan_variation_id: config.variationId,
    customer_id: customerId,
    setup_order_redirect_url: input.redirectUrl,
    external_reference: input.weddingId,
  });
  const subscriptionId = text(subscription["id"]);
  const orderId = text(subscription["setup_order_id"]);
  if (!subscriptionId || !orderId) throw new Error("The payment provider did not return a subscription.");
  const order = await revolut(config, "GET", `/api/orders/${encodeURIComponent(orderId)}`);
  const url = text(order["checkout_url"]);
  if (!url) throw new Error("The payment provider did not return a checkout page.");

  const { error } = await supabaseAdmin
    .from("wedding_plans")
    .upsert({ wedding_id: input.weddingId, source: "purchase", status: "pending", provider_ref: subscriptionId, provider_customer_id: customerId, updated_at: new Date().toISOString() }, { onConflict: "wedding_id" });
  if (error) throw new Error(error.message);
  return { status: "redirect", url };
}

/**
 * Reads the subscription's current state from Revolut and stores it. Notifications only say that
 * something changed, so this is the single place a paid plan is switched on or off.
 */
export async function syncSubscription(subscriptionId: string): Promise<PlanStatus | null> {
  const config = billingConfig();
  if (!config) return null;
  const subscription = await revolut(config, "GET", `/api/subscriptions/${encodeURIComponent(subscriptionId)}`);
  const status = planStatusFromProvider(text(subscription["state"]));
  const { data: rows, error } = await supabaseAdmin
    .from("wedding_plans")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("provider_ref", subscriptionId)
    .eq("source", "purchase")
    .select("wedding_id");
  if (error) throw new Error(error.message);
  return rows && rows.length > 0 ? status : null;
}

/** Re-checks the wedding's own subscription, used when the couple returns from checkout. */
export async function refreshWeddingPlan(weddingId: string): Promise<void> {
  const { data } = await supabaseAdmin.from("wedding_plans").select("provider_ref,source").eq("wedding_id", weddingId).maybeSingle();
  if (data?.source === "purchase" && data.provider_ref) await syncSubscription(data.provider_ref);
}

export async function cancelWeddingPlan(weddingId: string): Promise<{ ok: boolean }> {
  const config = billingConfig();
  if (!config) return { ok: false };
  const { data } = await supabaseAdmin.from("wedding_plans").select("provider_ref,source").eq("wedding_id", weddingId).maybeSingle();
  if (data?.source !== "purchase" || !data.provider_ref) return { ok: false };
  await revolut(config, "POST", `/api/subscriptions/${encodeURIComponent(data.provider_ref)}/cancel`);
  await syncSubscription(data.provider_ref);
  return { ok: true };
}
