import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/session";
import { PAGE_TYPES } from "./site-types";
import { countView, collectContact, addGuestPhoto, addGuestPost, cancelRegistryClaim, checkGuestLimit, claimRegistryItem, findRegistryClaim, hashGuestPassword, loadPublicSite, lookupByToken, submitRsvp } from "./public-site.server";

const slug = z.string().min(1).max(60);
const password = z.string().max(200).optional();

export const getPublicSite = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, password }).parse(d))
  .handler(async ({ data }) => {
    if (data.password) await checkGuestLimit(data.slug, "password");
    return loadPublicSite(data.slug, data.password);
  });

export const findRsvpParty = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, token: z.string().uuid() }).strict().parse(d))
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "lookup");
    return lookupByToken(data.slug, data.token);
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
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "reply");
    return submitRsvp(data);
  });

export const claimGift = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        slug,
        password,
        itemId: z.string().uuid(),
        name: z.string().trim().min(1).max(200),
        email: z.union([z.literal(""), z.string().trim().email().max(320)]),
        quantity: z.number().int().min(1).max(999),
        amountCents: z.number().int().min(1).max(100_000_000).nullable(),
        message: text(2000),
      })
      .strict()
      .parse(d),
  )
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "gift");
    // A claim also tests the site password, so it draws on the same allowance as unlocking.
    if (data.password) await checkGuestLimit(data.slug, "password");
    return claimRegistryItem(data);
  });

/** Tells a guest's browser whether its saved claim still exists, with the fund's current payment note. */
export const checkGift = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, password, token: z.string().uuid(), itemId: z.string().uuid() }).strict().parse(d))
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "lookup");
    if (data.password) await checkGuestLimit(data.slug, "password");
    return findRegistryClaim(data.slug, data.token, data.itemId, data.password);
  });

export const undoGift = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ slug, token: z.string().uuid() }).strict().parse(d))
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "gift");
    return cancelRegistryClaim(data.slug, data.token);
  });

export const postToSite = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({ slug, password, kind: z.enum(["note", "song"]), name: z.string().trim().min(1).max(120), body: z.string().trim().min(1).max(2000), artist: z.string().trim().max(200) })
      .strict()
      .parse(d),
  )
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "post");
    if (data.password) await checkGuestLimit(data.slug, "password");
    return addGuestPost(data);
  });

export const sharePhoto = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Photo required");
    const file = input.get("photo");
    if (!(file instanceof File)) throw new Error("Photo required");
    const pw = input.get("password");
    return {
      ...z.object({ slug, name: z.string().trim().min(1).max(120), caption: z.string().trim().max(300) }).parse({ slug: input.get("slug"), name: input.get("name"), caption: input.get("caption") ?? "" }),
      ...(typeof pw === "string" && pw ? { password: password.parse(pw) } : {}),
      file,
    };
  })
  .handler(async ({ data }) => {
    await checkGuestLimit(data.slug, "photo");
    if (data.password) await checkGuestLimit(data.slug, "password");
    return addGuestPhoto(data);
  });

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

export const sendContact = createServerFn({ method: "POST" })
  .validator((d)=>z.object({
    slug, password,
    firstName:z.string().trim().min(1).max(100),
    lastName:z.string().trim().max(100),
    email:z.string().trim().email().max(254),
    phone:z.string().trim().max(60),
    address:z.string().trim().max(500),
  }).strict().parse(d))
  .handler(async ({data})=>{
    await checkGuestLimit(data.slug,"post");
    if(data.password) await checkGuestLimit(data.slug,"password");
    const {slug, password, ...details}=data;
    return collectContact(slug,password,details);
  });

export const recordVisit = createServerFn({ method: "POST" })
  .validator((input)=>z.object({slug,page:z.enum(PAGE_TYPES),viewKey:z.string().uuid()}).strict().parse(input))
  .handler(async ({data})=>{
    await checkGuestLimit(data.slug,"view");
    await countView(data.slug,data.viewKey,data.page);
  });
