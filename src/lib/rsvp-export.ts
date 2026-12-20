import { toCsv, type InviteEvent, type ResponseRow } from "@/lib/wedding-rules";

interface ExportGuest {
  id: string;
  household_id: string;
  name: string;
  dietary: string;
}

interface ExportData {
  guests: ExportGuest[];
  households: { id: string; name: string; note: string | null }[];
  events: (InviteEvent & { name: string })[];
  invites: { event_id: string; guest_id: string }[];
  responses: ResponseRow[];
  questions: { id: string; prompt: string }[];
  answers: { question_id: string; household_id: string; answer: string }[];
}

export function rsvpRepliesCsv({ guests, households, events, invites, responses, questions, answers }: ExportData) {
  const guestsByHousehold = new Map<string, ExportGuest[]>();
  for (const guest of guests) {
    const group = guestsByHousehold.get(guest.household_id);
    if (group) group.push(guest);
    else guestsByHousehold.set(guest.household_id, [guest]);
  }

  const key = (a: string, b: string) => `${a}:${b}`;
  const inviteKeys = new Set(invites.map((row) => key(row.event_id, row.guest_id)));
  const responseByKey = new Map(responses.map((row) => [key(row.event_id, row.guest_id), row]));
  const answerByKey = new Map(answers.map((row) => [key(row.question_id, row.household_id), row.answer]));

  const rows: (string | null)[][] = [[
    "Household", "Guest", ...events.flatMap(({ name }) => [name, `${name} meal`]),
    "Dietary needs", ...questions.map(({ prompt }) => prompt), "Note",
  ]];

  function addRows(members: ExportGuest[], name: string, note: string | null) {
    for (const guest of members) {
      rows.push([
        name,
        guest.name,
        ...events.flatMap((event) => {
          const eventKey = key(event.id, guest.id);
          if (!event.invite_all && !inviteKeys.has(eventKey)) return ["not invited", ""];
          const response = responseByKey.get(eventKey);
          return [response?.response ?? "no reply", response?.response === "attending" ? response.meal_choice ?? "" : ""];
        }),
        guest.dietary,
        ...questions.map(({ id }) => answerByKey.get(key(id, guest.household_id)) ?? ""),
        note,
      ]);
    }
  }

  for (const household of households) {
    const members = guestsByHousehold.get(household.id);
    if (!members) continue;
    addRows(members, household.name, household.note);
    guestsByHousehold.delete(household.id);
  }
  // Don't silently drop a row if a household changed while paginated data was loading.
  for (const members of guestsByHousehold.values()) addRows(members, "", "");
  return toCsv(rows);
}
