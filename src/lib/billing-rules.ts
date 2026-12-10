// Pure rules for plans and billing. Covered by src/test/billing-rules.test.ts.

/** Premium price shown across the site. Changing the amount charged also needs a new plan at the payment provider. */
export const PREMIUM_PRICE = { amount: 9, currency: "USD", label: "$9", period: "month" } as const;

export const PLAN_STATUSES = ["pending", "active", "overdue", "cancelled", "finished"] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

/** Premium is on while a subscription is active, and stays on while a renewal payment is being retried. */
export function isPremiumStatus(status: string | null | undefined): boolean {
  return status === "active" || status === "overdue";
}

/** Maps the payment provider's subscription state to ours; anything unknown never unlocks Premium. */
export function planStatusFromProvider(state: string | null | undefined): PlanStatus {
  const s = (state ?? "").toLowerCase();
  return (PLAN_STATUSES as readonly string[]).includes(s) ? (s as PlanStatus) : "pending";
}

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const FIVE_MINUTES = 5 * 60 * 1000;

/**
 * Revolut signs "v1.<timestamp>.<raw body>" with HMAC SHA-256 and sends "v1=<hex>" (several, comma-separated,
 * while a secret is being rotated). The timestamp is in milliseconds and must be within five minutes of now.
 */
export async function isValidRevolutSignature(input: { secret: string; timestamp: string | null; signature: string | null; rawBody: string; now: number }): Promise<boolean> {
  if (!input.secret || !input.timestamp || !input.signature) return false;
  const sent = Number(input.timestamp);
  if (!Number.isFinite(sent) || Math.abs(input.now - sent) > FIVE_MINUTES) return false;
  const expected = `v1=${await hmacHex(input.secret, `v1.${input.timestamp}.${input.rawBody}`)}`;
  return input.signature.split(",").some((candidate) => sameText(candidate.trim(), expected));
}
