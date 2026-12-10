import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import { PREMIUM_PRICE, isPremiumStatus, isValidRevolutSignature, planStatusFromProvider } from "@/lib/billing-rules";

describe("billing rules", () => {
  it("charges $9 per month for Premium", () => {
    expect(PREMIUM_PRICE).toMatchObject({ amount: 9, currency: "USD", period: "month" });
  });

  it("unlocks Premium only for active or overdue subscriptions", () => {
    expect(isPremiumStatus("active")).toBe(true);
    expect(isPremiumStatus("overdue")).toBe(true);
    for (const s of ["pending", "cancelled", "finished", "", null, undefined]) expect(isPremiumStatus(s)).toBe(false);
  });

  it("never treats an unknown provider state as paid", () => {
    expect(planStatusFromProvider("ACTIVE")).toBe("active");
    expect(planStatusFromProvider("cancelled")).toBe("cancelled");
    expect(planStatusFromProvider("something_new")).toBe("pending");
    expect(planStatusFromProvider(null)).toBe("pending");
  });

  it("accepts only correctly signed, recent payment notifications", async () => {
    const secret = "wsk_test";
    const rawBody = '{"event":"SUBSCRIPTION_CANCELLED","subscription_id":"550e8400-e29b-41d4-a716-446655440000"}';
    const now = 1_800_000_000_000;
    const timestamp = String(now - 1000);
    const good = `v1=${createHmac("sha256", secret).update(`v1.${timestamp}.${rawBody}`).digest("hex")}`;
    const check = (over: Partial<Parameters<typeof isValidRevolutSignature>[0]>) => isValidRevolutSignature({ secret, timestamp, signature: good, rawBody, now, ...over });
    expect(await check({})).toBe(true);
    expect(await check({ signature: `v1=deadbeef,${good}` })).toBe(true);
    expect(await check({ rawBody: `${rawBody} ` })).toBe(false);
    expect(await check({ secret: "other" })).toBe(false);
    expect(await check({ signature: null })).toBe(false);
    expect(await check({ now: now + 6 * 60 * 1000 })).toBe(false);
  });
});
