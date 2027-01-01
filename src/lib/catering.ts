import { currentReplies, toCsv, type InviteEvent, type ResponseRow } from "@/lib/wedding-rules";

export interface CateringEvent extends InviteEvent {
  name: string;
  meal_options: string[];
  starts_at: string | null;
  venue: string;
}

interface CateringGuest {
  id: string;
  name: string;
  dietary: string;
  is_child: boolean;
}

interface CateringData {
  guests: CateringGuest[];
  invites: { event_id: string; guest_id: string }[];
  responses: ResponseRow[];
  tables: { id: string; name: string }[];
  seats: { table_id: string; guest_id: string }[];
}

export function cateringList(event: CateringEvent, data: CateringData) {
  const attendees = new Map(
    currentReplies([event], data.invites, data.responses)
      .filter((r) => r.response === "attending")
      .map((r) => [r.guest_id, r]),
  );
  const tables = new Map(data.tables.map((table, index) => [table.id, { ...table, index }]));
  const byGuest = new Map(data.seats.map((seat) => [seat.guest_id, tables.get(seat.table_id)]));
  return data.guests
    .flatMap((guest) => {
      const response = attendees.get(guest.id);
      if (!response) return [];
      const table = byGuest.get(guest.id);
      const meal = response.meal_choice;
      const review = meal ? !event.meal_options.includes(meal) : event.meal_options.length > 0;
      return [
        {
          id: guest.id,
          name: guest.name,
          child: guest.is_child,
          dietary: guest.dietary.trim(),
          table: table?.name ?? "",
          order: table?.index ?? tables.size,
          meal,
          review,
        },
      ];
    })
    .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export type CateringRow = ReturnType<typeof cateringList>[number];

export function cateringCsv(event: CateringEvent, rows: CateringRow[]) {
  return toCsv([
    ["Event", "Table", "Guest", "Child", "Meal", "Check meal", "Dietary needs"],
    ...rows.map((r) => [
      event.name,
      r.table,
      r.name,
      r.child ? "Yes" : "No",
      r.meal,
      r.review ? "Yes" : "",
      r.dietary,
    ]),
  ]);
}
