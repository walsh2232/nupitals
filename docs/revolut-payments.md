# Revolut payments for Premium — plan

Status: **built but switched off.** Nothing is charged while checkout is disabled. Do not activate it solely by changing the switch: complete merchant configuration, sandbox workflow tests, idempotency/concurrency fixes, webhook verification, lifecycle/reconciliation and launch approval first. The [roadmap](../roadmap.md) and [security audit](security-audit.md) track remaining readiness.

## What couples pay for

- Free: wedding website, guest list, RSVP with meals and questions, calendar and map links, messages, exports.
- Premium, $9 per month until cancelled: Premium designs, no "Made with Nupitals" line, seating chart.

## What Revolut needs from the owner

1. A **Revolut Business** account with a **Merchant account** enabled (Revolut Ultra is a personal plan; the Merchant API belongs to the Business account).
2. In the Business app: Merchant → API, the **secret key** (sandbox first, then live).
3. A subscription plan named "Nupitals Premium" with one variation: one phase, `cycle_duration: P1M`, no `cycle_count`, one flat item of 900 minor units in USD. Created once with `POST /api/subscription-plans`; keep the variation id.
4. A webhook pointing at `https://<published site>/api/public/revolut-webhook` subscribed to `SUBSCRIPTION_INITIATED`, `SUBSCRIPTION_CANCELLED`, `SUBSCRIPTION_OVERDUE`, `SUBSCRIPTION_FINISHED`; keep its signing secret.

## Settings (project secrets)

| Name | Value |
| --- | --- |
| `REVOLUT_CHECKOUT_ENABLED` | `true` turns checkout on; anything else keeps it off |
| `REVOLUT_ENVIRONMENT` | `live` for real money; anything else uses Revolut's sandbox |
| `REVOLUT_MERCHANT_SECRET_KEY` | Merchant API secret key |
| `REVOLUT_PREMIUM_VARIATION_ID` | id of the monthly plan variation |
| `REVOLUT_WEBHOOK_SECRET` | webhook signing secret |

## Flow

```text
Couple clicks "Upgrade" on /dashboard/premium
  -> startPremiumCheckout (signed in, own wedding only)
       POST /api/customers            (once per wedding, id stored)
       POST /api/subscriptions        plan_variation_id, customer_id,
                                      external_reference = wedding id,
                                      setup_order_redirect_url = /dashboard/premium?checkout=done
       GET  /api/orders/{setup_order_id} -> checkout_url
       plan row saved as "pending"
  -> browser goes to Revolut's hosted checkout page
  -> couple pays; Revolut saves the card and redirects back
  -> /dashboard/premium?checkout=done calls refreshPremium, which reads the
     subscription from Revolut and stores its state ("active" unlocks Premium)
Later: Revolut renews monthly. Webhooks (signed, verified) trigger the same re-read:
  overdue   -> Premium stays on while Revolut retries the card
  cancelled / finished -> Premium switches off
Couple clicks "Cancel Premium" -> POST /api/subscriptions/{id}/cancel, then re-read
```

Revolut sends no notification when a subscription becomes active, so activation is read when the couple returns from checkout (and again whenever they open the Premium page while pending).

## Where the code lives

- `src/lib/billing-rules.ts` — price, which states unlock Premium, webhook signature check (tested).
- `src/lib/billing.server.ts` — Revolut calls and the on/off switch.
- `src/lib/billing.functions.ts` — what the Premium page calls.
- `src/routes/api/public/revolut-webhook.ts` — signed notifications from Revolut.
- Database: `wedding_plans` (status, subscription id, customer id); `is_premium()` gates paid features in the database itself.

## Before switching on

- [ ] Run one sandbox purchase end to end (the Revolut calls have not been exercised against a real account yet).
- [ ] Confirm whether cancelling ends Premium at once or at the end of the paid month, and word the cancel button to match.
- [ ] Confirm how sales tax/VAT is handled; Revolut does not file taxes for the seller.
- [ ] Add refund and terms pages linked from pricing.
- [ ] Switch `REVOLUT_ENVIRONMENT` to `live` and replace the keys.
