import { createFileRoute } from "@tanstack/react-router";

// Retired endpoint. Never process or persist payment notifications.
export const Route = createFileRoute("/api/public/revolut-webhook")({
  server: { handlers: { POST: () => new Response("Not found", { status: 404 }) } },
});
