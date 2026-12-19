import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/session";
import type { Database } from "@/integrations/supabase/types";
import { adminSessionVerified, canRevokeAdmin } from "./admin-rules";
import { isPremiumStatus } from "./billing-rules";
import { isValidSlug, todayIso } from "./wedding-rules";

type AuthContext = { claims: { aal?: string; amr?: unknown }; userId: string; supabase: SupabaseClient<Database> };
type CountQuery = PromiseLike<{ count: number | null; error: { message: string } | null }>;

async function requireAdmin(context: AuthContext) {
  if (!adminSessionVerified(context.claims)) throw new Error("Authenticator verification required");
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("Admin access required");
}

async function exactCount(query: CountQuery): Promise<number> {
  const { count, error } = await query;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

function embeddedCount(value: unknown): number {
  if (Array.isArray(value)) {
    const first = value[0] as { count?: unknown } | undefined;
    return typeof first?.count === "number" ? first.count : 0;
  }
  if (typeof value === "object" && value !== null && "count" in value) {
    const count = (value as { count?: unknown }).count;
    return typeof count === "number" ? count : 0;
  }
  return 0;
}

function cleanSearch(value: string): string {
  return value.trim().replace(/[%_(),]/g, " ").slice(0, 80);
}

interface WeddingQueryRow {
  id: string;
  slug: string;
  partner_one: string;
  partner_two: string;
  wedding_date: string | null;
  location: string;
  theme: string;
  privacy: string;
  published: boolean;
  rsvp_deadline: string | null;
  created_at: string;
  guests?: unknown;
  households?: unknown;
  events?: unknown;
  messages?: unknown;
  rsvp_responses?: unknown;
}

function weddingSummary(row: WeddingQueryRow) {
  return {
    id: row.id,
    slug: row.slug,
    partnerOne: row.partner_one,
    partnerTwo: row.partner_two,
    weddingDate: row.wedding_date,
    location: row.location,
    theme: row.theme,
    privacy: row.privacy,
    published: row.published,
    rsvpDeadline: row.rsvp_deadline,
    createdAt: row.created_at,
    guests: embeddedCount(row.guests),
    households: embeddedCount(row.households),
    events: embeddedCount(row.events),
    messages: embeddedCount(row.messages),
    responses: embeddedCount(row.rsvp_responses),
  };
}

const weddingListSelect = "id,slug,partner_one,partner_two,wedding_date,location,theme,privacy,published,rsvp_deadline,created_at,guests(count),households(count),events(count),messages(count),rsvp_responses(count)";
const weddingPreviewSelect = "id,slug,partner_one,partner_two,wedding_date,location,theme,privacy,published,rsvp_deadline,created_at";

export const getAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (error) throw new Error("Unable to determine account access.");
    return { isAdmin: data === true, verified: data === true && adminSessionVerified(context.claims) };
  });

export const getAdminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const [weddings, published, guests, households, respondedHouseholds, messages, recentResult, upcomingResult] = await Promise.all([
      exactCount(admin.from("weddings").select("id", { count: "exact", head: true })),
      exactCount(admin.from("weddings").select("id", { count: "exact", head: true }).eq("published", true)),
      exactCount(admin.from("guests").select("id", { count: "exact", head: true })),
      exactCount(admin.from("households").select("id", { count: "exact", head: true })),
      exactCount(admin.from("households").select("id", { count: "exact", head: true }).not("responded_at", "is", null)),
      exactCount(admin.from("messages").select("id", { count: "exact", head: true })),
      admin.from("weddings").select(weddingPreviewSelect).order("created_at", { ascending: false }).limit(6),
      admin.from("weddings").select(weddingPreviewSelect).not("wedding_date", "is", null).gte("wedding_date", todayIso()).order("wedding_date").limit(5),
    ]);
    if (recentResult.error) throw new Error(recentResult.error.message);
    if (upcomingResult.error) throw new Error(upcomingResult.error.message);
    return {
      stats: { weddings, published, drafts: weddings - published, guests, households, respondedHouseholds, messages },
      recent: ((recentResult.data ?? []) as unknown as WeddingQueryRow[]).map(weddingSummary),
      upcoming: ((upcomingResult.data ?? []) as unknown as WeddingQueryRow[]).map(weddingSummary),
    };
  });

export const getAdminWeddings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ search: z.string().max(100).default(""), status: z.enum(["all", "published", "draft"]).default("all"), page: z.number().int().min(0).max(100000).default(0) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const pageSize = 20;
    let query = admin.from("weddings").select(weddingListSelect, { count: "exact" }).order("created_at", { ascending: false });
    const search = cleanSearch(data.search);
    if (search) query = query.or(`partner_one.ilike.%${search}%,partner_two.ilike.%${search}%,slug.ilike.%${search}%,location.ilike.%${search}%`);
    if (data.status === "published") query = query.eq("published", true);
    if (data.status === "draft") query = query.eq("published", false);
    const from = data.page * pageSize;
    const { data: rows, count, error } = await query.range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    return { rows: ((rows ?? []) as unknown as WeddingQueryRow[]).map(weddingSummary), total: count ?? 0, page: data.page, pageSize };
  });

interface MessageQueryRow {
  id: string;
  wedding_id: string;
  kind: string;
  subject: string;
  body: string;
  audience: string;
  created_at: string;
  weddings?: unknown;
  message_recipients?: unknown;
}

function messageSummary(row: MessageQueryRow) {
  const related = Array.isArray(row.weddings) ? row.weddings[0] : row.weddings;
  const wedding = (typeof related === "object" && related !== null ? related : {}) as { slug?: string; partner_one?: string; partner_two?: string };
  return {
    id: row.id,
    weddingId: row.wedding_id,
    kind: row.kind,
    subject: row.subject,
    body: row.body,
    audience: row.audience,
    createdAt: row.created_at,
    recipients: embeddedCount(row.message_recipients),
    wedding: { slug: wedding.slug ?? "", partnerOne: wedding.partner_one ?? "", partnerTwo: wedding.partner_two ?? "" },
  };
}

export const getAdminWedding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ weddingId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const [weddingResult, guests, households, respondedHouseholds, responses, attending, members, eventsResult, messagesResult, planResult] = await Promise.all([
      admin.from("weddings").select(weddingPreviewSelect).eq("id", data.weddingId).maybeSingle(),
      exactCount(admin.from("guests").select("id", { count: "exact", head: true }).eq("wedding_id", data.weddingId)),
      exactCount(admin.from("households").select("id", { count: "exact", head: true }).eq("wedding_id", data.weddingId)),
      exactCount(admin.from("households").select("id", { count: "exact", head: true }).eq("wedding_id", data.weddingId).not("responded_at", "is", null)),
      exactCount(admin.from("rsvp_responses").select("id", { count: "exact", head: true }).eq("wedding_id", data.weddingId)),
      exactCount(admin.from("rsvp_responses").select("id", { count: "exact", head: true }).eq("wedding_id", data.weddingId).eq("response", "attending")),
      exactCount(admin.from("wedding_members").select("wedding_id", { count: "exact", head: true }).eq("wedding_id", data.weddingId)),
      admin.from("events").select("id,name,starts_at,venue,address,description").eq("wedding_id", data.weddingId).order("position").limit(30),
      admin.from("messages").select("id,wedding_id,kind,subject,body,audience,created_at,message_recipients(count)").eq("wedding_id", data.weddingId).order("created_at", { ascending: false }).limit(8),
      admin.from("wedding_plans").select("status,source").eq("wedding_id", data.weddingId).maybeSingle(),
    ]);
    if (weddingResult.error) throw new Error(weddingResult.error.message);
    if (!weddingResult.data) return { status: "not_found" as const };
    if (eventsResult.error) throw new Error(eventsResult.error.message);
    if (messagesResult.error) throw new Error(messagesResult.error.message);
    return {
      status: "ok" as const,
      wedding: weddingSummary(weddingResult.data as unknown as WeddingQueryRow),
      stats: { guests, households, respondedHouseholds, responses, attending, members },
      plan: { premium: isPremiumStatus(planResult.data?.status), paid: planResult.data?.source === "purchase" && isPremiumStatus(planResult.data.status) },
      events: eventsResult.data ?? [],
      messages: ((messagesResult.data ?? []) as unknown as MessageQueryRow[]).map(messageSummary),
    };
  });

export const setAdminWeddingState = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ weddingId: z.string().uuid(), published: z.boolean().optional(), privacy: z.enum(["public", "hidden", "password"]).optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const patch: { published?: boolean; privacy?: "public" | "hidden" | "password" } = {};
    if (data.published !== undefined) patch.published = data.published;
    if (data.privacy !== undefined) patch.privacy = data.privacy;
    if (Object.keys(patch).length === 0) return { ok: true as const };
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const { error } = await admin.from("weddings").update(patch).eq("id", data.weddingId);
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

/** Gives or removes complimentary Premium. A Premium the couple pays for is never changed from here. */
export const setAdminPremium = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ weddingId: z.string().uuid(), premium: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const { data: row, error: readError } = await admin.from("wedding_plans").select("status,source").eq("wedding_id", data.weddingId).maybeSingle();
    if (readError) throw new Error(readError.message);
    if (row?.source === "purchase" && isPremiumStatus(row.status)) return { ok: false as const };
    if (data.premium) {
      const { error } = await admin.from("wedding_plans").upsert({ wedding_id: data.weddingId, source: "gift", status: "active", provider_ref: null, updated_at: new Date().toISOString() }, { onConflict: "wedding_id" });
      if (error) throw new Error(error.message);
    } else {
      const { error } = await admin.from("wedding_plans").delete().eq("wedding_id", data.weddingId).eq("source", "gift");
      if (error) throw new Error(error.message);
    }
    return { ok: true as const };
  });

export const getAdminMessages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ search: z.string().max(100).default(""), kind: z.enum(["all", "save_the_date", "invitation", "update"]).default("all"), page: z.number().int().min(0).max(100000).default(0) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const pageSize = 20;
    let query = admin.from("messages").select("id,wedding_id,kind,subject,body,audience,created_at,weddings!inner(slug,partner_one,partner_two),message_recipients(count)", { count: "exact" }).order("created_at", { ascending: false });
    const search = cleanSearch(data.search);
    if (search) query = query.ilike("subject", `%${search}%`);
    if (data.kind !== "all") query = query.eq("kind", data.kind);
    const from = data.page * pageSize;
    const { data: rows, count, error } = await query.range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    return { rows: ((rows ?? []) as unknown as MessageQueryRow[]).map(messageSummary), total: count ?? 0, page: data.page, pageSize };
  });

export const getAdminTeam = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const { data: roles, error } = await admin.from("user_roles").select("user_id,created_at").eq("role", "admin").order("created_at");
    if (error) throw new Error(error.message);
    const wanted = new Set((roles ?? []).map((row) => row.user_id));
    const accounts = new Map<string, { id: string; email?: string }>();
    for (let page = 1; page <= 50 && accounts.size < wanted.size; page += 1) {
      const { data, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (listError) throw new Error(listError.message);
      for (const user of data.users) if (wanted.has(user.id)) accounts.set(user.id, { id: user.id, ...(user.email ? { email: user.email } : {}) });
      if (data.users.length < 200) break;
    }
    return {
      currentUserId: context.userId,
      admins: (roles ?? []).map((role) => ({ id: role.user_id, email: accounts.get(role.user_id)?.email ?? "Email unavailable", grantedAt: role.created_at })),
    };
  });

export const grantAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ email: z.string().trim().email().max(320) }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const email = data.email.toLowerCase();
    let userId: string | null = null;
    for (let page = 1; page <= 50 && !userId; page += 1) {
      const { data: users, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
      if (error) throw new Error(error.message);
      userId = users.users.find((user) => user.email_confirmed_at && user.email?.toLowerCase() === email)?.id ?? null;
      if (users.users.length < 200) break;
    }
    if (!userId) return { ok: false as const, error: "That person needs a verified Nupitals account before you can grant admin access." };
    const { error } = await admin.from("user_roles").insert({ user_id: userId, role: "admin" });
    if (error && error.code !== "23505") throw new Error(error.message);
    return { ok: true as const, userId };
  });

export const revokeAdminAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await requireAdmin(context);
    if (!canRevokeAdmin(context.userId, data.userId)) return { ok: false as const, error: "You can't remove your own admin access." };
    const { supabaseAdmin: admin } = await import("@/integrations/supabase/admin.server");
    const { error } = await admin.from("user_roles").delete().eq("user_id", data.userId).eq("role", "admin");
    if (error?.message === "platform_owner_protected") return { ok: false as const, error: "The platform owner's access cannot be removed." };
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const adminCreateSite = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => z.object({
    owner_email: z.string().trim().email().max(254),
    site_slug: z.string().trim().refine(isValidSlug),
    first_partner: z.string().trim().min(1).max(100),
    second_partner: z.string().trim().min(1).max(100),
    site_location: z.string().trim().max(200),
    site_date: z.union([z.literal(""), z.string().date()]),
    publish_now: z.boolean(),
  }).parse(value))
  .handler(async ({ context, data }) => {
    await requireAdmin(context);
    const result = await context.supabase.rpc("admin_create_site", data);
    if (result.error) {
      if (result.error.message.includes("verified_owner_required")) throw new Error("Enter the email of a confirmed account.");
      if (result.error.message.includes("slug_taken")) throw new Error("That web address is taken.");
      throw new Error("Site creation failed. Check the details and try again.");
    }
    return result.data;
  });
