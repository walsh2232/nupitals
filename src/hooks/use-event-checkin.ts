import { queryOptions, useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { guestFullName } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import {
  searchKey,
  type CheckInEvent,
  type RosterEntry,
  type RosterGuest,
} from "@/lib/event-checkin";

// Keep each request within the data API row cap, including large invitation lists.
async function pages<T>(
  get: (
    start: number,
    end: number,
  ) => PromiseLike<{
    data: T[] | null;
    error: { message: string } | null;
  }>,
) {
  const rows: T[] = [];
  const size = 1000;
  for (let start = 0; ; start += size) {
    const { data, error } = await get(start, start + size - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < size) return rows;
  }
}

export const checkInEventsQuery = (site: string) =>
  queryOptions({
    queryKey: ["check-in-events", site],
    queryFn: () =>
      pages<CheckInEvent>((start, end) =>
        supabase
          .from("events")
          .select("id,name,starts_at,venue")
          .eq("wedding_id", site)
          .order("starts_at")
          .order("position")
          .order("id")
          .range(start, end),
      ),
  });

export const checkInRosterQuery = (site: string, occasion: string) =>
  queryOptions({
    queryKey: ["check-in-roster", site, occasion],
    refetchInterval: 15_000,
    retry: false,
    queryFn: async (): Promise<RosterEntry[]> => {
      const rows = await pages<RosterGuest>((start, end) =>
        supabase
          .rpc("event_checkin_roster", { site, occasion })
          .order("last_name")
          .order("first_name")
          .order("guest_id")
          .range(start, end),
      );
      return rows.map((row) => {
        const name = guestFullName(row);
        const search = [name, row.household].map(searchKey).join(" ");
        return { ...row, name, search };
      });
    },
  });

export function useArrival(site: string, occasion: string) {
  const client = useQueryClient();
  const mutationKey = ["set-event-arrival", site, occasion];
  const pending = useMutationState({
    filters: { mutationKey, status: "pending" },
    select: (mutation) => (mutation.state.variables as RosterEntry).guest_id,
  });
  const { mutate } = useMutation({
    mutationKey,
    // Never queue a tap while offline for delivery after the event.
    networkMode: "always",
    retry: false,
    mutationFn: async (row: RosterEntry) => {
      const { error } = await supabase.rpc("set_event_arrival", {
        site,
        occasion,
        guest: row.guest_id,
        arrived: !row.arrival,
        expected_revision: row.revision,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: (_, row) => {
      toast.success(row.arrival ? `Undid arrival for ${row.name}` : `${row.name} checked in`);
    },
    onError: (error) => {
      if (error.message === "arrival_changed" || error.message === "not_eligible") {
        toast.error("The guest’s status changed. Check the updated roster.");
      } else {
        toast.error("Couldn’t confirm this change. Refresh the roster before trying again.");
      }
    },
    onSettled: () =>
      client.invalidateQueries({ queryKey: checkInRosterQuery(site, occasion).queryKey }),
  });
  return { pending, setArrival: mutate };
}
