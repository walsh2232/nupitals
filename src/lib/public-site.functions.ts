import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/session";
import { hashGuestPassword, loadPublicSite, lookupByName, lookupByToken, submitRsvp } from "./public-site.server";

const slug = z.string().min(1).max(60);
const password = z.string().max(200).optional();

export const getPublicSite = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, password }).parse(d))
  .handler(async ({ data }) => loadPublicSite(data.slug, data.password));

export const findRsvpParty = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z.object({ slug, password, name: z.string().max(200).optional(), token: z.string().uuid().optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    if (data.token) return lookupByToken(data.slug, data.token);
    return lookupByName(data.slug, data.name ?? "", data.password);
  });

const text = (max: number) => z.string().max(max);

export const sendRsvp = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        slug,
        token: z.string().uuid(),
        note: text(2000),
        guests: z.array(z.object({ id: z.string().uuid(), firstName: text(100), lastName: text(100), dietary: text(500) })).max(30),
        responses: z
          .array(z.object({ eventId: z.string().uuid(), guestId: z.string().uuid(), response: z.enum(["attending", "declined"]), mealChoice: text(200).nullable() }))
          .max(300),
        answers: z.array(z.object({ questionId: z.string().uuid(), answer: text(2000) })).max(50),
      })
      .parse(d),
  )
  .handler(async ({ data }) => submitRsvp(data));

/** Sets or clears the guest password. RLS limits the update to the couple's own wedding. */
export const setGuestPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ weddingId: z.string().uuid(), password: z.string().max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const hash = data.password.trim() ? await hashGuestPassword(data.weddingId, data.password) : null;
    const { data: rows, error } = await context.supabase.from("weddings").update({ guest_password_hash: hash }).eq("id", data.weddingId).select("id");
    if (error || !rows || rows.length === 0) return { ok: false as const };
    return { ok: true as const };
  });
