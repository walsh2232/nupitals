import { Suspense, useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Download, Printer, Utensils } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { downloadCsv, guestFullName, seatingQuery, type GuestData } from "@/hooks/use-wedding-data";
import { cateringCsv, cateringList, type CateringEvent } from "@/lib/catering";
import { formatEventTime } from "@/lib/site-types";

interface Props {
  weddingId: string;
  event: CateringEvent;
  data: Pick<GuestData, "guests" | "invites" | "responses">;
}

export function CateringDialog(props: Props) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="mt-3">
          <Utensils aria-hidden="true" /> Catering &amp; place cards
        </Button>
      </DialogTrigger>
      <DialogContent className="catering-dialog max-h-[90dvh] w-[95vw] max-w-3xl overflow-y-auto">
        <DialogTitle className="pr-6 break-words">{props.event.name}</DialogTitle>
        <DialogDescription>Confirmed guests with table assignments from Seating.</DialogDescription>
        <Suspense fallback={<p role="status">Loading table assignments…</p>}>
          <CateringSheet {...props} />
        </Suspense>
      </DialogContent>
    </Dialog>
  );
}

function CateringSheet({ weddingId, event, data }: Props) {
  const { data: seating } = useSuspenseQuery(seatingQuery(weddingId));
  const [filter, setFilter] = useState("all");
  const [cards, setCards] = useState(false);
  const rows = cateringList(event, {
    ...seating,
    invites: data.invites,
    responses: data.responses,
    guests: data.guests.map((guest) => ({
      id: guest.id,
      name: guestFullName(guest),
      is_child: guest.is_child,
      dietary: guest.dietary,
    })),
  });
  const filters = [
    { value: "all", label: "All attending", rows },
    { value: "dietary", label: "Dietary needs", rows: rows.filter((r) => r.dietary) },
    { value: "meal", label: "Check meal", rows: rows.filter((r) => r.review) },
    { value: "table", label: "Unseated", rows: rows.filter((r) => !r.table) },
  ];
  const selection = filters.find((f) => f.value === filter)!;
  const visible = selection.rows;
  const counts = new Map<string, number>();
  for (const { meal, review } of visible) {
    if (meal && !review) counts.set(meal, (counts.get(meal) ?? 0) + 1);
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Guest selection"
          className="max-w-full rounded-md border bg-background p-2 text-sm"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          {filters.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label} ({f.rows.length})
            </option>
          ))}
        </select>
        <Button variant="outline" size="sm" onClick={() => setCards(!cards)}>
          {cards ? "Show catering sheet" : "Show place cards"}
        </Button>
        <Button size="sm" disabled={!visible.length} onClick={() => window.print()}>
          <Printer aria-hidden="true" /> Print {cards ? "cards" : "sheet"}
        </Button>
        {!cards && (
          <Button
            variant="outline"
            size="sm"
            disabled={!visible.length}
            onClick={() => downloadCsv("catering.csv", cateringCsv(event, visible))}
          >
            <Download aria-hidden="true" /> CSV
          </Button>
        )}
      </div>
      {!visible.length && <p role="status">No guests match this selection.</p>}
      {cards ? (
        <ul
          className="catering-print grid gap-2 sm:grid-cols-2 print:block"
          aria-label="Place cards"
        >
          {visible.map((guest) => (
            <li key={guest.id} className="break-inside-avoid border p-6 text-center break-words">
              <p className="font-display text-3xl">{guest.name}</p>
              {guest.table && <p className="mt-2 text-sm tracking-wider">{guest.table}</p>}
            </li>
          ))}
        </ul>
      ) : (
        <div className="catering-print min-w-0 break-words text-sm">
          <h2 className="text-2xl">
            {event.name} · {selection.label} ({visible.length})
          </h2>
          <p>
            {formatEventTime(event.starts_at)} {event.venue}
          </p>
          <ul className="my-3 flex flex-wrap gap-x-4 font-medium">
            {[...counts].map(([meal, count]) => (
              <li key={meal}>
                {meal} · {count}
              </li>
            ))}
          </ul>
          {visible.some((r) => r.review) && (
            <p className="mb-3">
              Check missing choices and meals no longer on the menu with the guest.
            </p>
          )}
          <table className="w-full table-fixed text-left [&_tr]:break-inside-avoid [&_tr]:border-b [&_td]:py-2 [&_td]:pr-2 [&_td]:align-top">
            <thead>
              <tr>
                <th>Table</th>
                <th>Guest</th>
                <th>Meal</th>
                <th>Dietary needs</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>{r.table || "Unseated"}</td>
                  <td>
                    {r.name}
                    {r.child && " (child)"}
                  </td>
                  <td>
                    {r.meal || "—"} {r.review && <strong>Check meal</strong>}
                  </td>
                  <td className="whitespace-pre-line">{r.dietary || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
