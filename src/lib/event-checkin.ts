import type { Database, Tables } from "@/integrations/supabase/types";
import { toCsv } from "@/lib/wedding-rules";

export type CheckInEvent = Pick<Tables<"events">, "id" | "name" | "starts_at" | "venue">;
export type RosterGuest =
  Database["public"]["Functions"]["event_checkin_roster"]["Returns"][number];
export type RosterEntry = RosterGuest & { name: string; search: string };

// Private lookup supports partial names in any script and ignores punctuation and accents.
export function searchKey(value: string) {
  return value
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, "");
}

export function rosterGroups(entries: RosterEntry[]) {
  const confirmed = entries.filter((row) => row.reply === "attending");
  return {
    Invited: entries,
    Confirmed: confirmed,
    Waiting: confirmed.filter((row) => !row.arrival),
    Arrived: confirmed.filter((row) => row.arrival),
  };
}

export function searchRoster(entries: RosterEntry[], query: string) {
  const terms = query.split(/\s+/).map(searchKey).filter(Boolean);
  return entries.filter((row) => terms.every((term) => row.search.includes(term)));
}

export function rosterCsv(event: CheckInEvent, entries: RosterEntry[]) {
  return toCsv([
    ["Event", "Household", "Guest", "Table", "RSVP", "Status", "Arrival time (UTC)"],
    ...entries.map((row) => [
      event.name,
      row.household,
      row.name,
      row.table_name,
      row.reply,
      row.arrival ? "Arrived" : row.reply === "attending" ? "Waiting" : "",
      row.arrival,
    ]),
  ]);
}
