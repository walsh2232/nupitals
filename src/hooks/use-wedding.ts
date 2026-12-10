import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/browser";
import { isPremiumStatus } from "@/lib/billing-rules";
import type { Tables } from "@/integrations/supabase/types";

export type Wedding = Tables<"weddings">;

/** The signed-in couple's wedding, or null before they finish the welcome flow. */
export const weddingQuery = queryOptions({
  queryKey: ["wedding"],
  queryFn: async (): Promise<Wedding | null> => {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) return null;
    const { data: member, error } = await supabase.from("wedding_members").select("wedding_id").eq("user_id", auth.user.id).order("created_at").limit(1).maybeSingle();
    if (error) throw error;
    if (!member) return null;
    const { data: wedding, error: e2 } = await supabase.from("weddings").select("*").eq("id", member.wedding_id).single();
    if (e2) throw e2;
    return wedding;
  },
});

export function useWedding(): Wedding {
  const { data } = useSuspenseQuery(weddingQuery);
  if (!data) throw new Error("No wedding found for this account");
  return data;
}

/** Whether the wedding has Premium. Couples can read this but only a payment or an admin changes it. */
export const premiumQuery = (weddingId: string) =>
  queryOptions({
    queryKey: ["wedding-plan", weddingId],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.from("wedding_plans").select("status").eq("wedding_id", weddingId).maybeSingle();
      if (error) throw error;
      return isPremiumStatus(data?.status);
    },
  });

export function usePremium(weddingId: string): boolean {
  return useSuspenseQuery(premiumQuery(weddingId)).data;
}
