import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/browser";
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
