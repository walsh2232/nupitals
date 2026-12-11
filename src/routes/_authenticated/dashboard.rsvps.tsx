import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Copy, Download, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { downloadCsv, guestDataQuery, guestFullName } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { formatWeddingDate } from "@/lib/site-types";
import { computeTotals, isInvited, matchesSearch, summarizeRsvp, toCsv } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/rsvps")({
  head: () => ({ meta: [
    { title: "RSVPs — Everly" },
    { name: "description", content: "Manage wedding RSVP replies, meals, deadlines and custom questions." },
    { property: "og:title", content: "RSVPs — Everly" },
    { property: "og:description", content: "Manage wedding RSVP replies, meals, deadlines and custom questions." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: RsvpsPage,
});

function RsvpsPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(guestDataQuery(wedding.id));
  const [deadline, setDeadline] = useState(wedding.rsvp_deadline ?? "");
  const [question, setQuestion] = useState("");
  const [followUpSearch, setFollowUpSearch] = useState("");
  const [linkStatus, setLinkStatus] = useState("all");
  const [dietaryEventId, setDietaryEventId] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: guestDataQuery(wedding.id).queryKey });

  const totals = computeTotals(
    data.guests.map((g) => g.id),
    data.events,
    data.invites,
    data.responses,
  );

  async function saveDeadline(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase
      .from("weddings")
      .update({ rsvp_deadline: deadline || null })
      .eq("id", wedding.id);
    if (error) {
      toast.error("We couldn't save the deadline.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey });
    toast.success(deadline ? `Guests can reply until ${formatWeddingDate(deadline)}` : "The RSVP deadline is removed");
  }

  async function addQuestion(e: FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    const { error } = await supabase.from("rsvp_questions").insert({ wedding_id: wedding.id, prompt: question.trim(), position: data.questions.length });
    if (error) {
      toast.error("We couldn't add that question.");
      return;
    }
    setQuestion("");
    await refresh();
  }

  async function removeQuestion(id: string) {
    await supabase.from("rsvp_questions").delete().eq("id", id);
    await refresh();
  }

  const summary = summarizeRsvp(data.guests, data.events, data.invites, data.responses);
  const { invitedHouseholds, waitingHouseholds, outstandingByHousehold } = summary;
  const waiting = data.households.filter((h) =>
    waitingHouseholds.has(h.id) && matchesSearch(h.name, followUpSearch) &&
    (linkStatus === "all" || (linkStatus === "opened") === Boolean(h.link_opened_at)),
  );
  const replied = invitedHouseholds.size - waitingHouseholds.size;
  const replyRate = invitedHouseholds.size ? Math.round((replied / invitedHouseholds.size) * 100) : 0;
  const dietaryEvent = data.events.find((event) => event.id === dietaryEventId);
  const { dietaryGuestIds } = dietaryEvent
    ? summarizeRsvp(data.guests, [dietaryEvent], data.invites, data.responses)
    : summary;
  const dietary = data.guests.filter((g) => dietaryGuestIds.has(g.id));
  const mealRows = totals.byEvent.flatMap((event, index) =>
    Object.entries(event.meals).map(([meal, count]) => [data.events[index]!.name, meal, count]),
  );

  function exportFollowUps() {
    downloadCsv("rsvp-follow-ups.csv", toCsv([
      ["Household", "Link opened", "Outstanding replies"],
      ...waiting.map((h) => [h.name, h.link_opened_at ? "Yes" : "No", outstandingByHousehold.get(h.id)]),
    ]));
  }

  function exportDietary() {
    downloadCsv("dietary-needs.csv", toCsv([
      ["Guest", "Dietary needs", "Event"],
      ...dietary.map((g) => [guestFullName(g), g.dietary.trim(), dietaryEvent?.name ?? "All events"]),
    ]));
  }

  async function copyLink(householdName: string, token: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/w/${wedding.slug}/rsvp?t=${token}`);
      toast.success(`RSVP link for ${householdName} copied`);
    } catch {
      toast.error("Couldn't copy the RSVP link. Check your browser's clipboard permissions and try again.");
    }
  }

  function replyFor(guestId: string, eventId: string) {
    return data.responses.find((r) => r.guest_id === guestId && r.event_id === eventId);
  }

  function onExport() {
    const header = ["Household", "Guest", ...data.events.flatMap((e) => [e.name, `${e.name} meal`]), "Dietary needs", ...data.questions.map((q) => q.prompt), "Note"];
    const rows: (string | null)[][] = [header];
    for (const g of data.guests) {
      const h = data.households.find((x) => x.id === g.household_id);
      rows.push([
        h?.name ?? "",
        guestFullName(g),
        ...data.events.flatMap((e) => {
          if (!isInvited(e, g.id, data.invites)) return ["not invited", ""];
          const r = replyFor(g.id, e.id);
          return [r ? r.response : "no reply", r?.meal_choice ?? ""];
        }),
        g.dietary,
        ...data.questions.map((q) => data.answers.find((a) => a.question_id === q.id && a.household_id === g.household_id)?.answer ?? ""),
        h?.note ?? "",
      ]);
    }
    downloadCsv("rsvp-replies.csv", toCsv(rows));
  }

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate text-4xl">RSVPs</h1>
        <Button variant="outline" onClick={onExport} disabled={data.guests.length === 0}>
          <Download aria-hidden="true" /> Export replies
        </Button>
      </div>

      <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Invited" value={totals.invited} />
        <Stat label="Attending" value={totals.attending} />
        <Stat label="Declined" value={totals.declined} />
        <Stat label="Awaiting reply" value={totals.awaiting} />
      </section>

      {invitedHouseholds.size > 0 ? (
        <section aria-label="Reply progress" className="rounded-lg border bg-card p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
            <p className="text-sm font-medium">
              {replied} of {invitedHouseholds.size} households have completed their RSVP
            </p>
            <p className="text-sm text-muted-foreground">{replyRate}%</p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Invitations replied" aria-valuemin={0} aria-valuemax={100} aria-valuenow={replyRate}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${replyRate}%` }} />
          </div>
        </section>
      ) : null}

      <section>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-3xl">By event</h2>
          <Button variant="outline" size="sm" disabled={mealRows.length === 0}
            onClick={() => downloadCsv("meal-counts.csv", toCsv([["Event", "Meal", "Count"], ...mealRows]))}>
            Export meal counts
          </Button>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {data.events.map((e) => {
            const t = totals.byEvent.find((x) => x.eventId === e.id);
            if (!t) return null;
            const meals = Object.entries(t.meals);
            return (
              <div key={e.id} className="rounded-lg border bg-card p-4">
                <h3 className="text-2xl">{e.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t.attending} attending · {t.declined} declined · {t.awaiting} awaiting · {t.invited} invited
                </p>
                {meals.length > 0 ? (
                  <ul className="mt-2 text-sm">
                    {meals.map(([meal, count]) => (
                      <li key={meal}>
                        {meal}: {count}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-2xl">Reply deadline</h2>
          <p className="mt-1 text-sm text-muted-foreground">Guests can reply and change their reply through this day.</p>
          <form onSubmit={saveDeadline} className="mt-3 flex items-end gap-2">
            <div className="min-w-0 flex-1 space-y-1">
              <Label htmlFor="deadline">Reply by</Label>
              <Input id="deadline" type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            </div>
            <Button type="submit">Save</Button>
          </form>
        </section>

        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-2xl">Your questions</h2>
          <p className="mt-1 text-sm text-muted-foreground">Asked once per household, such as a song request.</p>
          <ul className="mt-3 space-y-1">
            {data.questions.map((q) => (
              <li key={q.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                <span>{q.prompt}</span>
                <Button variant="ghost" size="icon" aria-label={`Remove question: ${q.prompt}`} onClick={() => void removeQuestion(q.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
          <form onSubmit={addQuestion} className="mt-2 flex gap-2">
            <Input aria-label="New question" placeholder="What song gets you dancing?" value={question} onChange={(e) => setQuestion(e.target.value)} />
            <Button type="submit" variant="outline">
              <Plus aria-hidden="true" /> Add
            </Button>
          </form>
        </section>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border bg-card p-4" aria-label="Still waiting on">
          <h2 className="text-2xl">Still waiting on</h2>
          <p className="mt-1 text-sm text-muted-foreground">Copy a personal RSVP link to send a nudge by text or email.</p>
          {waitingHouseholds.size > 0 ? <div className="mt-3 flex flex-wrap gap-2">
            <Input aria-label="Search follow-ups" placeholder="Find a household" value={followUpSearch} onChange={(e) => setFollowUpSearch(e.target.value)} />
            <select aria-label="Filter follow-ups by link status" className="h-9 rounded-md border bg-background px-3 text-sm" value={linkStatus} onChange={(e) => setLinkStatus(e.target.value)}>
              <option value="all">Any link status</option>
              <option value="opened">Opened link</option>
              <option value="unopened">Unopened link</option>
            </select>
            <Button variant="outline" size="sm" disabled={waiting.length === 0} onClick={exportFollowUps}>Export follow-ups</Button>
          </div> : null}
          {waiting.length === 0 ? <p className="mt-3 text-sm">{waitingHouseholds.size > 0 ? "No households match these filters." : invitedHouseholds.size === 0 ? "Invite guests to an event to start collecting replies." : "Everyone has replied."}</p> : null}
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
            {waiting.map((h) => {
              const outstanding = outstandingByHousehold.get(h.id);
              return (
                <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{h.name}</span>
                    <span className="block text-xs text-muted-foreground">{h.link_opened_at ? "Opened their link" : "Hasn't opened their link"}</span>
                    <span className="block text-xs text-muted-foreground">{outstanding} {outstanding === 1 ? "reply" : "replies"} outstanding</span>
                  </span>
                  <Button variant="ghost" size="sm" aria-label={`Copy RSVP link for ${h.name}`} onClick={() => void copyLink(h.name, h.rsvp_token)}>
                    <Copy aria-hidden="true" /> Copy link
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="rounded-lg border bg-card p-4" aria-label="Dietary needs">
          <h2 className="text-2xl">Dietary needs</h2>
          <p className="mt-1 text-sm text-muted-foreground">From guests who are attending, ready for your caterer.</p>
          {data.events.length > 0 ? <div className="mt-3 flex flex-wrap gap-2">
            <select aria-label="Filter dietary needs by event" className="h-9 rounded-md border bg-background px-3 text-sm" value={dietaryEvent?.id ?? ""} onChange={(e) => setDietaryEventId(e.target.value)}>
              <option value="">All events</option>
              {data.events.map((event) => <option key={event.id} value={event.id}>{event.name}</option>)}
            </select>
            <Button variant="outline" size="sm" disabled={dietary.length === 0} onClick={exportDietary}>Export dietary needs</Button>
          </div> : null}
          {dietary.length === 0 ? <p className="mt-3 text-sm">No dietary needs so far.</p> : null}
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto text-sm">
            {dietary.map((g) => (
              <li key={g.id}>
                <span className="font-medium">{guestFullName(g)}</span> <span className="text-muted-foreground">· {g.dietary}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section>
        <h2 className="text-3xl">Replies</h2>
        {data.households.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Add guests to start collecting replies.</p> : null}
        <ul className="mt-3 space-y-3">
          {data.households.map((h) => {
            const guests = data.guests.filter((g) => g.household_id === h.id);
            const status = !invitedHouseholds.has(h.id)
              ? "No event invitations"
              : !waitingHouseholds.has(h.id)
                ? "Replied"
                : h.responded_at
                  ? "Replies outstanding"
                  : h.link_opened_at ? "Opened their link" : "Awaiting reply";
            const answers = data.questions.flatMap((q) => {
              const a = data.answers.find((x) => x.question_id === q.id && x.household_id === h.id)?.answer;
              return a ? [{ prompt: q.prompt, answer: a }] : [];
            });
            return (
              <li key={h.id} className="rounded-lg border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <h3 className="truncate font-sans text-base font-semibold">{h.name}</h3>
                  <span className="text-xs text-muted-foreground">{status}</span>
                </div>
                <ul className="mt-2 space-y-1 text-sm">
                  {guests.map((g) => (
                    <li key={g.id}>
                      <span className="font-medium">{guestFullName(g)}</span>
                      {data.events
                        .filter((e) => isInvited(e, g.id, data.invites))
                        .map((e) => {
                          const r = replyFor(g.id, e.id);
                          return (
                            <span key={e.id} className="text-muted-foreground">
                              {" · "}
                              {e.name}: {r ? (r.response === "attending" ? `Attending${r.meal_choice ? ` (${r.meal_choice})` : ""}` : "Declined") : "No reply"}
                            </span>
                          );
                        })}
                      {g.dietary ? <span className="text-muted-foreground"> · Dietary: {g.dietary}</span> : null}
                    </li>
                  ))}
                </ul>
                {answers.map((a) => (
                  <p key={a.prompt} className="mt-2 text-sm">
                    <span className="text-muted-foreground">{a.prompt}</span> {a.answer}
                  </p>
                ))}
                {h.note ? <p className="mt-2 text-sm italic">"{h.note}"</p> : null}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
