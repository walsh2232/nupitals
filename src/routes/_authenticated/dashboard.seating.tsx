import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Download, Plus, Trash2, UsersRound, Wand2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWedding } from "@/hooks/use-wedding";
import { downloadCsv, guestDataQuery, guestFullName, seatingQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { seatingEligibility, seatingPreview, seatingSummary, toCsv } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/seating")({
  head: () => ({
    meta: [
      { title: "Seating — Nupitals" },
      { name: "description", content: "Plan your tables and seat your wedding guests." },
      { property: "og:title", content: "Seating — Nupitals" },
      { property: "og:description", content: "Plan your tables and seat your wedding guests." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SeatingPage,
});

const selectClass = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm";

function SeatingPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data: guestData } = useSuspenseQuery(guestDataQuery(wedding.id));
  const { data: seating } = useSuspenseQuery(seatingQuery(wedding.id));
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState("8");
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [keepTogether, setKeepTogether] = useState(false);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: seatingQuery(wedding.id).queryKey });
  const guestIds = guestData.guests.map((g) => g.id);
  const { invited, declined, excluded } = seatingEligibility(
    guestIds,
    guestData.events,
    guestData.invites,
    guestData.responses,
  );
  const summary = seatingSummary(seating.tables, seating.seats, guestIds, excluded);
  const guestById = new Map(guestData.guests.map((g) => [g.id, g]));
  const households = new Map(guestData.households.map((h) => [h.id, h.name]));
  const householdName = (id: string) => households.get(guestById.get(id)?.household_id ?? "") ?? "";
  const preview = reviewing
    ? seatingPreview(seating.tables, seating.seats, guestData.guests, excluded, keepTogether)
    : null;
  const totalSeats = seating.tables.reduce((n, t) => n + t.capacity, 0);

  async function run(
    action: () => PromiseLike<{ error: { message: string } | null }>,
    failed: string,
  ) {
    setBusy(true);
    try {
      const { error } = await action();
      if (error) throw error;
      return true;
    } catch {
      toast.error(failed);
      await queryClient.invalidateQueries({ queryKey: guestDataQuery(wedding.id).queryKey });
      return false;
    } finally {
      await refresh();
      setBusy(false);
    }
  }

  async function addTable(e: FormEvent) {
    e.preventDefault();
    const seats = Math.round(Number(capacity));
    if (!name.trim() || !Number.isFinite(seats) || seats < 1 || seats > 50) {
      toast.error("Give the table a name and between 1 and 50 seats.");
      return;
    }
    const ok = await run(
      () =>
        supabase.from("seating_tables").insert({
          wedding_id: wedding.id,
          name: name.trim(),
          capacity: seats,
          position: seating.tables.length,
        }),
      "We couldn't add that table.",
    );
    if (ok) setName("");
  }

  const seat = (guestId: string, tableId: string) =>
    run(
      () =>
        supabase
          .from("seat_assignments")
          .insert({ wedding_id: wedding.id, table_id: tableId, guest_id: guestId }),
      "We couldn't seat that guest.",
    );
  const unseat = (guestId: string) =>
    run(
      () =>
        supabase
          .from("seat_assignments")
          .delete()
          .eq("wedding_id", wedding.id)
          .eq("guest_id", guestId),
      "We couldn't change that seat.",
    );
  const removeTable = (tableId: string) =>
    run(
      () => supabase.from("seating_tables").delete().eq("id", tableId),
      "We couldn't remove that table.",
    );

  async function savePlan() {
    if (!preview?.placements.length || busy) return;
    const placed = preview.placements;
    const ok = await run(
      () =>
        supabase
          .from("seat_assignments")
          .insert(placed.map((p) => ({ ...p, wedding_id: wedding.id }))),
      "We couldn't save these seats. Check the latest guest list and table capacities.",
    );
    if (ok) {
      setReviewing(false);
      toast.success(`${placed.length} ${placed.length === 1 ? "guest" : "guests"} seated`);
    }
  }

  function onExport() {
    const rows: (string | number)[][] = [["Table", "Guest", "Household", "Dietary needs"]];
    for (const t of seating.tables) {
      for (const id of summary.tables.find((x) => x.tableId === t.id)?.guestIds ?? []) {
        const g = guestById.get(id);
        if (g) rows.push([t.name, guestFullName(g), householdName(id), g.dietary]);
      }
    }
    downloadCsv("seating-chart.csv", toCsv(rows));
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate text-4xl">Seating</h1>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => setReviewing(true)}
            disabled={busy || seating.tables.length === 0}
          >
            <Wand2 aria-hidden="true" /> <span className="hidden sm:inline">Fill tables</span>
            <span className="sm:hidden">Fill</span>
          </Button>
          <Button variant="outline" onClick={onExport} disabled={summary.seated === 0}>
            <Download aria-hidden="true" /> <span className="hidden sm:inline">Export</span>
          </Button>
        </div>
      </div>

      <Dialog open={reviewing} onOpenChange={(open) => !busy && setReviewing(open)}>
        <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl grid-rows-[auto_minmax(0,1fr)_auto] rounded-xl p-5 sm:p-6">
          <DialogHeader className="pr-6 text-left">
            <DialogTitle className="font-display text-3xl font-normal">
              Review seating plan
            </DialogTitle>
            <DialogDescription>Only guests waiting for seats will be added.</DialogDescription>
          </DialogHeader>
          {preview && (
            <div className="min-w-0 space-y-4 overflow-y-auto pr-1 text-sm [overflow-wrap:anywhere]">
              <div className="flex items-center gap-2">
                <Checkbox
                  id="keep-together"
                  checked={keepTogether}
                  disabled={busy}
                  onCheckedChange={(checked) => setKeepTogether(checked === true)}
                />
                <Label htmlFor="keep-together">Only seat households that fit together</Label>
              </div>
              {preview.splitHouseholds.length > 0 && (
                <div className="flex gap-3 rounded-lg bg-accent p-3 text-accent-foreground">
                  <UsersRound aria-hidden className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Split across tables</p>
                    {preview.splitHouseholds.map((id) => (
                      <p key={id}>{households.get(id)}</p>
                    ))}
                  </div>
                </div>
              )}
              {preview.additions.map((table) => (
                <section key={table.tableId} className="rounded-lg border bg-card">
                  <div className="flex items-baseline justify-between gap-2 border-b px-4 py-2">
                    <h3 className="text-xl">{table.name}</h3>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {table.guestIds.length} of {table.capacity} seats
                    </span>
                  </div>
                  <ul className="divide-y px-4">
                    {table.guestIds
                      .filter((id) => !table.added.includes(id))
                      .map((id) => (
                        <li
                          key={id}
                          className="flex flex-wrap items-center justify-between gap-x-3 py-2"
                        >
                          <span>{guestFullName(guestById.get(id)!)}</span>
                          <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                            Already seated
                          </span>
                        </li>
                      ))}
                    {table.added.map((id) => (
                      <li
                        key={id}
                        className="flex flex-wrap items-center justify-between gap-x-3 py-2"
                      >
                        <span>{guestFullName(guestById.get(id)!)}</span>
                        <span className="text-xs text-muted-foreground">{householdName(id)}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              {!preview.placements.length && (
                <p>
                  {summary.unseated.length
                    ? "No placements fit. Add a table or adjust your seating preferences."
                    : "No guests are waiting for seats."}
                </p>
              )}
              {preview.remaining.length > 0 && (
                <details>
                  <summary className="cursor-pointer font-medium">
                    {preview.remaining.length} still to seat
                  </summary>
                  <ul className="mt-2 text-muted-foreground">
                    {preview.remaining.map((id) => (
                      <li key={id}>{guestFullName(guestById.get(id)!)}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
          <DialogFooter className="gap-y-2">
            <Button variant="outline" disabled={busy} onClick={() => setReviewing(false)}>
              Cancel
            </Button>
            <Button disabled={busy || !preview?.placements.length} onClick={() => void savePlan()}>
              {busy
                ? "Saving…"
                : `Save ${preview?.placements.length ?? 0} ${preview?.placements.length === 1 ? "seat" : "seats"}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section aria-label="Seating totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Tables" value={seating.tables.length} />
        <Stat label="Seats" value={totalSeats} />
        <Stat label="Seated" value={summary.seated} />
        <Stat label="Still to seat" value={summary.unseated.length} />
      </section>

      <form
        onSubmit={addTable}
        className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end"
      >
        <div className="space-y-1">
          <Label htmlFor="table-name">Table name</Label>
          <Input
            id="table-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Table 1, Head table, Family"
            maxLength={60}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="table-seats">Seats</Label>
          <Input
            id="table-seats"
            type="number"
            min={1}
            max={50}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={busy}>
          <Plus aria-hidden="true" /> Add table
        </Button>
      </form>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Tables">
          {seating.tables.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Add your first table to start seating guests.
            </p>
          ) : null}
          <ul className="grid gap-4 sm:grid-cols-2">
            {seating.tables.map((t) => {
              const info = summary.tables.find((x) => x.tableId === t.id);
              const ids = info?.guestIds ?? [];
              return (
                <li key={t.id} className="rounded-lg border bg-card p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                    <h2 className="truncate text-2xl">{t.name}</h2>
                    <ConfirmDelete
                      title={`Remove ${t.name}?`}
                      description="Guests at this table go back to the list of guests still to seat."
                      onConfirm={() => void removeTable(t.id)}
                    >
                      <Button variant="ghost" size="icon" aria-label={`Remove ${t.name}`}>
                        <Trash2 />
                      </Button>
                    </ConfirmDelete>
                  </div>
                  <p
                    className={`text-sm ${info?.over ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {ids.length} of {t.capacity} seats taken{info?.over ? " — over capacity" : ""}
                  </p>
                  <ul className="mt-3 space-y-1 text-sm">
                    {ids.map((id) => {
                      const g = guestById.get(id);
                      if (!g) return null;
                      return (
                        <li
                          key={id}
                          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"
                        >
                          <span className="truncate">
                            {guestFullName(g)}
                            {!invited.has(id) ? (
                              <span className="text-destructive"> · not invited</span>
                            ) : declined.includes(id) ? (
                              <span className="text-destructive"> · declined</span>
                            ) : null}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7"
                            aria-label={`Remove ${guestFullName(g)} from ${t.name}`}
                            disabled={busy}
                            onClick={() => void unseat(id)}
                          >
                            <X />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>

        <section aria-label="Still to seat" className="rounded-lg border bg-card p-4 lg:self-start">
          <h2 className="text-2xl">Still to seat</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {guestData.events.length > 0
              ? "Guest list includes current invitations and excludes guests who declined."
              : "You can plan seating before sending invitations."}
          </p>
          {summary.unseated.length === 0 ? (
            <p className="mt-3 text-sm">
              {guestIds.length === 0 ? "Add guests first." : "No guests are waiting for seats."}
            </p>
          ) : null}
          <ul className="mt-3 space-y-2">
            {summary.unseated.map((id) => {
              const g = guestById.get(id);
              if (!g) return null;
              return (
                <li
                  key={id}
                  className="grid grid-cols-[minmax(0,1fr)_9rem] items-center gap-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{guestFullName(g)}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {householdName(id)}
                    </span>
                  </span>
                  <select
                    className={selectClass}
                    aria-label={`Table for ${guestFullName(g)}`}
                    value=""
                    disabled={busy || seating.tables.length === 0}
                    onChange={(e) => (e.target.value ? void seat(id, e.target.value) : undefined)}
                  >
                    <option value="">Choose table</option>
                    {seating.tables.map((t) => {
                      const info = summary.tables.find((x) => x.tableId === t.id);
                      return (
                        <option key={t.id} value={t.id} disabled={(info?.free ?? 0) === 0}>
                          {t.name} ({info?.free ?? 0} free)
                        </option>
                      );
                    })}
                  </select>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
