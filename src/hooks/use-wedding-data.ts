import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";

const PAGE = 1000;

// The data API returns at most 1000 rows per request, so large guest lists are read in pages.
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

export interface GuestData {
  households: Tables<"households">[];
  guests: Tables<"guests">[];
  events: Tables<"events">[];
  invites: Tables<"event_invites">[];
  responses: Tables<"rsvp_responses">[];
  questions: Tables<"rsvp_questions">[];
  answers: Tables<"rsvp_answers">[];
}

export const guestDataQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["guest-data", weddingId],
    queryFn: async (): Promise<GuestData> => {
      const [households, guests, events, invites, responses, questions, answers] = await Promise.all([
        fetchAll<Tables<"households">>((a, b) => supabase.from("households").select("*").eq("wedding_id", weddingId).order("name").order("id").range(a, b)),
        fetchAll<Tables<"guests">>((a, b) => supabase.from("guests").select("*").eq("wedding_id", weddingId).order("created_at").order("id").range(a, b)),
        fetchAll<Tables<"events">>((a, b) => supabase.from("events").select("*").eq("wedding_id", weddingId).order("position").order("id").range(a, b)),
        fetchAll<Tables<"event_invites">>((a, b) => supabase.from("event_invites").select("*").eq("wedding_id", weddingId).order("id").range(a, b)),
        fetchAll<Tables<"rsvp_responses">>((a, b) => supabase.from("rsvp_responses").select("*").eq("wedding_id", weddingId).order("id").range(a, b)),
        fetchAll<Tables<"rsvp_questions">>((a, b) => supabase.from("rsvp_questions").select("*").eq("wedding_id", weddingId).order("position").order("id").range(a, b)),
        fetchAll<Tables<"rsvp_answers">>((a, b) => supabase.from("rsvp_answers").select("*").eq("wedding_id", weddingId).order("id").range(a, b)),
      ]);
      return { households, guests, events, invites, responses, questions, answers };
    },
  });

export const pagesQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["site-pages", weddingId],
    queryFn: async () => {
      const { data, error } = await supabase.from("site_pages").select("*").eq("wedding_id", weddingId).order("position");
      if (error) throw error;
      return data;
    },
  });

export const seatingQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["seating", weddingId],
    queryFn: async () => {
      const [tables, seats] = await Promise.all([
        fetchAll<Tables<"seating_tables">>((a, b) => supabase.from("seating_tables").select("*").eq("wedding_id", weddingId).order("position").order("created_at").range(a, b)),
        fetchAll<Tables<"seat_assignments">>((a, b) => supabase.from("seat_assignments").select("*").eq("wedding_id", weddingId).order("created_at").order("id").range(a, b)),
      ]);
      return { tables, seats };
    },
  });

export const followUpsQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["follow-ups", weddingId],
    refetchInterval: 60000,
    notifyOnChangeProps: ["data", "dataUpdatedAt"],
    queryFn: () => fetchAll<Tables<"rsvp_followups">>((a,b) => supabase.from("rsvp_followups").select("*").eq("wedding_id",weddingId).is("prepared_at",null).order("due_at").order("id").range(a,b)),
  });

export const messagesQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["messages", weddingId],
    queryFn: async () => {
      const [messages, recipients] = await Promise.all([
        fetchAll<Tables<"messages">>((a, b) => supabase.from("messages").select("*").eq("wedding_id", weddingId).order("created_at", { ascending: false }).order("id").range(a, b)),
        fetchAll<Tables<"message_recipients">>((a, b) => supabase.from("message_recipients").select("*").eq("wedding_id", weddingId).order("id").range(a, b)),
      ]);
      return { messages, recipients };
    },
  });

export const registryQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["registry", weddingId],
    queryFn: async () => {
      const [items, gifts] = await Promise.all([
        fetchAll<Tables<"registry_items">>((a, b) => supabase.from("registry_items").select("*").eq("wedding_id", weddingId).order("position").order("created_at").order("id").range(a, b)),
        fetchAll<Tables<"gifts">>((a, b) => supabase.from("gifts").select("*").eq("wedding_id", weddingId).order("created_at", { ascending: false }).order("id").range(a, b)),
      ]);
      return { items, gifts };
    },
  });

export const contactsQuery = (weddingId:string) => queryOptions({
  queryKey:["contacts",weddingId],
  queryFn:()=>fetchAll<Tables<"contact_submissions">>((a,b)=>supabase.from("contact_submissions").select("*").eq("wedding_id",weddingId).order("created_at",{ascending:false}).order("id").range(a,b)),
});

export const planningQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["planning", weddingId],
    queryFn: async () => {
      const [plans, payments] = await Promise.all([
        fetchAll<Tables<"plans">>((a,b) => supabase.from("plans").select("*").eq("wedding_id",weddingId).order("due_date").order("starts_at").order("title").order("id").range(a,b)),
        fetchAll<Tables<"plan_payments">>((a,b) => supabase.from("plan_payments").select("*").eq("wedding_id",weddingId).order("paid_on").order("id").range(a,b)),
      ]);
      return {plans,payments};
    },
  });

export const vendorQuotesQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["planning", weddingId, "vendor-quotes"],
    queryFn: () =>
      fetchAll<Tables<"vendor_quotes">>((from, to) =>
        supabase.from("vendor_quotes").select("*").eq("wedding_id", weddingId).order("id").range(from, to),
      ),
  });

export const guestPostsQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["guest-posts", weddingId],
    queryFn: () => fetchAll<Tables<"guest_posts">>((a, b) => supabase.from("guest_posts").select("*").eq("wedding_id", weddingId).order("created_at", { ascending: false }).order("id").range(a, b)),
  });

export function guestFullName(g: { first_name: string; last_name: string; is_plus_one: boolean }): string {
  const name = `${g.first_name} ${g.last_name}`.trim();
  return name || (g.is_plus_one ? "Plus-one (name to come)" : "Unnamed guest");
}

export function downloadCsv(filename: string, csv: string) {
  downloadFile(filename, new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
}

export function downloadFile(filename: string, file: Blob) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
