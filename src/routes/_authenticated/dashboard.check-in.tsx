import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Download, RefreshCw, Search, Undo2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { checkInEventsQuery, checkInRosterQuery, useArrival } from "@/hooks/use-event-checkin";
import { useWedding } from "@/hooks/use-wedding";
import { downloadCsv } from "@/hooks/use-wedding-data";
import { rosterCsv, rosterGroups, searchRoster, type CheckInEvent } from "@/lib/event-checkin";
import { formatEventTime } from "@/lib/site-types";

export const Route = createFileRoute("/_authenticated/dashboard/check-in")({
  head: () => ({
    meta: [{ title: "Guest check-in — Nupitals" }, { name: "robots", content: "noindex" }],
  }),
  component: CheckInPage,
});

function CheckInPage() {
  const wedding = useWedding();
  const { data: events } = useSuspenseQuery(checkInEventsQuery(wedding.id));
  const [selected, setSelected] = useState(events[0]?.id);
  const event = events.find((item) => item.id === selected);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl">Guest check-in</h1>
      {events.length ? (
        <div className="mt-4">
          <Label htmlFor="check-in-event">Event</Label>
          <select
            id="check-in-event"
            value={event?.id ?? ""}
            onChange={(e) => setSelected(e.target.value)}
            className="mt-1 h-11 w-full rounded-md border border-input bg-card px-3 text-base"
          >
            {!event && <option value="">Choose an event</option>}
            {events.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {formatEventTime(item.starts_at)}
              </option>
            ))}
          </select>
          {event && (
            <>
              <p className="mt-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
                {formatEventTime(event.starts_at)}
                {event.venue && ` · ${event.venue}`}
              </p>
              <EventRoster key={`${wedding.id}:${event.id}`} site={wedding.id} event={event} />
            </>
          )}
        </div>
      ) : (
        <div className="mt-6 rounded-xl border bg-card p-5">
          <p>Add an event to start checking in guests.</p>
          <Button asChild className="mt-3">
            <Link to="/dashboard/events">Manage events</Link>
          </Button>
        </div>
      )}
    </div>
  );
}

const filters = ["Invited", "Confirmed", "Waiting", "Arrived"] as const;
const pageSize = 50;
const localTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function EventRoster({ site, event }: { site: string; event: CheckInEvent }) {
  const roster = useQuery(checkInRosterQuery(site, event.id));
  const { pending, setArrival } = useArrival(site, event.id);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("Invited");
  const [limit, setLimit] = useState(pageSize);
  const groups = useMemo(() => rosterGroups(roster.data ?? []), [roster.data]);
  const matches = searchRoster(groups[filter], query);
  const total = groups.Confirmed.length;
  const arrived = total - groups.Waiting.length;
  const stale = roster.isError || roster.isPaused;

  return (
    <section aria-label="Event roster" className="mt-4">
      {stale && (
        <div role="alert" className="mb-3 rounded-lg border p-3 text-sm">
          Couldn’t update the roster. Check your connection and refresh before checking in guests.
          <Button className="ml-2" variant="outline" onClick={() => void roster.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {roster.data ? (
        <>
          <div
            role="group"
            aria-label="Filter by status"
            className="grid grid-cols-4 gap-1 sm:gap-2"
          >
            {filters.map((label) => (
              <button
                key={label}
                type="button"
                aria-label={`${groups[label].length} ${label}`}
                aria-pressed={filter === label}
                onClick={() => {
                  setFilter(label);
                  setLimit(pageSize);
                }}
                className="min-w-0 cursor-pointer rounded-lg border bg-card py-2 text-xs hover:border-primary focus-visible:ring-2 aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground sm:text-sm"
              >
                <span className="block text-xl font-medium tabular-nums">
                  {groups[label].length}
                </span>
                {label}
              </button>
            ))}
          </div>
          {total > 0 && (
            <Progress
              className="mt-3 h-1.5"
              value={Math.round((100 * arrived) / total)}
              aria-label="Confirmed guests who have arrived"
              aria-valuetext={`${arrived} of ${total}`}
            />
          )}
          <div className="mt-4 flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="absolute top-3.5 left-3 size-4 text-muted-foreground"
              />
              <Input
                type="search"
                autoComplete="off"
                aria-label="Search by guest or household"
                placeholder="Guest or household"
                className="h-11 bg-card pl-9"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLimit(pageSize);
                }}
              />
            </div>
            <Button
              aria-label="Refresh roster"
              variant="outline"
              className="size-11 shrink-0"
              disabled={roster.isFetching}
              onClick={() => void roster.refetch()}
            >
              <RefreshCw
                aria-hidden="true"
                className={roster.isFetching ? "motion-safe:animate-spin" : ""}
              />
            </Button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 py-1">
            <p role="status" className="text-xs text-muted-foreground">
              {matches.length} {matches.length === 1 ? "guest" : "guests"} · {arrived} of {total}{" "}
              arrived
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={stale || !!pending.length || !roster.data.length}
              onClick={() =>
                downloadCsv(`check-in-${event.id}.csv`, rosterCsv(event, groups.Invited))
              }
            >
              <Download aria-hidden="true" /> Export roster
            </Button>
          </div>
          {matches.length ? (
            <ul className="divide-y rounded-xl border bg-card">
              {matches.slice(0, limit).map((row) => {
                const saving = pending.includes(row.guest_id);
                const identity = `${row.name}, ${row.household}`;
                return (
                  <li key={row.guest_id} className="flex items-center gap-2 px-3 py-3 sm:px-4">
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <p className="font-medium">{row.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {row.household}
                        {row.table_name && ` · ${row.table_name}`}
                      </p>
                      {row.arrival ? (
                        <p className="text-sm font-medium text-primary">
                          Arrived{" "}
                          <time dateTime={row.arrival}>
                            {localTime.format(new Date(row.arrival))}
                          </time>
                        </p>
                      ) : row.reply === "attending" ? (
                        <p className="text-sm text-muted-foreground">Confirmed</p>
                      ) : null}
                    </div>
                    {row.reply === "attending" ? (
                      <Button
                        className="h-11 min-w-24 px-3"
                        variant={row.arrival ? "outline" : "default"}
                        disabled={saving || stale}
                        aria-label={
                          row.arrival ? `Undo arrival for ${identity}` : `Check in ${identity}`
                        }
                        onClick={() => setArrival(row)}
                      >
                        {saving ? (
                          "Saving…"
                        ) : row.arrival ? (
                          <>
                            <Undo2 aria-hidden="true" /> Undo
                          </>
                        ) : (
                          <>
                            <Check aria-hidden="true" /> Check in
                          </>
                        )}
                      </Button>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        {row.reply === "declined" ? "Declined" : "No reply"}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="rounded-xl border bg-card p-5 text-center">
              {roster.data.length ? (
                <>
                  <p>No guests match this search and status.</p>
                  <Button
                    variant="link"
                    onClick={() => {
                      setQuery("");
                      setFilter("Invited");
                      setLimit(pageSize);
                    }}
                  >
                    Show all invited guests
                  </Button>
                </>
              ) : (
                <>
                  <p>No guests are invited to this event yet.</p>
                  <Button variant="link" asChild>
                    <Link to="/dashboard/events">Manage invitations</Link>
                  </Button>
                </>
              )}
            </div>
          )}
          {matches.length > limit && (
            <Button
              variant="outline"
              className="mt-3 w-full"
              onClick={() => setLimit(limit + pageSize)}
            >
              Show more ({matches.length - limit} remaining)
            </Button>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            Only confirmed guests can check in. Arrival times use this device’s time zone.
          </p>
        </>
      ) : !stale ? (
        <p role="status">Loading roster…</p>
      ) : null}
    </section>
  );
}
