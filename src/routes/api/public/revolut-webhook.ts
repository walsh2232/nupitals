import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { isValidRevolutSignature } from "@/lib/billing-rules";
import { billingConfig, syncSubscription } from "@/lib/billing.server";

const payload = z.object({ event: z.string().max(100), subscription_id: z.string().uuid().optional() });

// Revolut calls this when a subscription changes. It answers 404 while checkout is switched off.
export const Route = createFileRoute("/api/public/revolut-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["REVOLUT_WEBHOOK_SECRET"];
        if (!billingConfig() || !secret) return new Response("Not found", { status: 404 });
        const rawBody = await request.text();
        const valid = await isValidRevolutSignature({
          secret,
          timestamp: request.headers.get("revolut-request-timestamp"),
          signature: request.headers.get("revolut-signature"),
          rawBody,
          now: Date.now(),
        });
        if (!valid) return new Response("Invalid signature", { status: 401 });
        let json: unknown;
        try {
          json = JSON.parse(rawBody);
        } catch {
          return new Response("Invalid body", { status: 400 });
        }
        const parsed = payload.safeParse(json);
        if (!parsed.success) return new Response("Invalid body", { status: 400 });
        if (parsed.data.event.startsWith("SUBSCRIPTION_") && parsed.data.subscription_id) {
          await syncSubscription(parsed.data.subscription_id);
        }
        return new Response(null, { status: 204 });
      },
    },
  },
});
