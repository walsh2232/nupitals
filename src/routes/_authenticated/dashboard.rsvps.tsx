import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Copy, Download, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { householdReplyStatuses } from "@/lib/wedding-rules";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { downloadCsv, guestDataQuery, guestFullName } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { formatWeddingDate } from "@/lib/site-types";
import { contactQuestions, contactSheet, computeTotals, isInvited, toCsv } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/rsvps")({
  head: () => ({ meta: [
    { title: "RSVPs — Nupitals" },
    { name: "description", content: "Manage wedding RSVP replies, meals, deadlines and custom questions." },
    { property: "og:title", content: "RSVPs — Nupitals" },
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
  const [audience, setAudience] = useState("all");
  const refresh = () => queryClient.invalidateQueries({ queryKey: guestDataQuery(wedding.id).queryKey });

  const contacts = contactSheet(data.households, data.questions, data.answers);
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

  async function addQuestion(e: FormEvent, prompt = question.trim(), target = audience) {
    e.preventDefault();
    if (!prompt || data.questions.some((q) => q.prompt === prompt)) return;
    const { error } = await supabase.from("rsvp_questions").insert({ wedding_id: wedding.id, prompt, audience: target, position: data.questions.length });
    if (error) {
      toast.error("We couldn't add that question.");
      return;
    }
    if (prompt === question.trim()) { setQuestion(""); setAudience("all"); }
    await refresh();
  }

  async function removeQuestion(id: string) {
    if (data.answers.some((a) => a.question_id === id && a.answer) &&
      !window.confirm("Remove this question and permanently delete its answers?")) return;
    const { error } = await supabase.from("rsvp_questions").delete().eq("id", id);
    if (error) { toast.error("Could not remove that question."); return; }
    await refresh();
  }

  const statusByHousehold = householdReplyStatuses(data.households, data.guests, data);
  const tracked = data.households.filter((h) => statusByHousehold.get(h.id) !== "no-invitation");
  const replied = tracked.filter((h) => statusByHousehold.get(h.id) === "complete").length;
  const waiting = tracked.filter((h) => statusByHousehold.get(h.id) !== "complete");
  const replyRate = tracked.length ? Math.round((replied / tracked.length) * 100) : 0;
  const dietary = data.guests.filter((g) => g.dietary.trim() && data.responses.some((r) => r.guest_id === g.id && r.response === "attending"));

  function copyLink(householdName: string, token: string) {
    void navigator.clipboard.writeText(`${window.location.origin}/w/${wedding.slug}/rsvp?t=${token}`);
    toast.success(`RSVP link for ${householdName} copied`);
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

      {tracked.length > 0 ? (
        <section aria-label="Reply progress" className="rounded-lg border bg-card p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
            <p className="text-sm font-medium">
              {replied} of {tracked.length} {tracked.length === 1 ? "household has" : "households have"} fully replied
            </p>
            <p className="text-sm text-muted-foreground">{replyRate}%</p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-secondary" role="progressbar" aria-label="Complete household replies" aria-valuemin={0} aria-valuemax={100} aria-valuenow={replyRate}>
            <div className="h-full rounded-full bg-primary" style={{ width: `${replyRate}%` }} />
          </div>
        </section>
      ) : null}

      <section>
        <h2 className="text-3xl">By event</h2>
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
                <span>{q.prompt}{q.audience !== "all" && <span className="block text-xs text-muted-foreground">{q.audience === "attending" ? "If anyone accepts" : "If everyone declines"}</span>}</span>
                <Button variant="ghost" size="icon" aria-label={`Remove question: ${q.prompt}`} onClick={() => void removeQuestion(q.id)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
          <div className="my-4 space-y-2 rounded-md border p-3">
            <h3 className="font-medium">Collect contact details</h3>
            <p className="text-sm text-muted-foreground">Choose optional fields to add to each household’s RSVP. Anyone with their personal link can see their answers.</p>
            <div className="flex flex-wrap gap-2">
              {contactQuestions.map((field) => (
                <Button key={field.type} size="sm" variant="outline" disabled={data.questions.some((q) => q.prompt === field.prompt)}
                  onClick={(e) => void addQuestion(e, field.prompt, "all")}>
                  <Plus aria-hidden="true" />{field.label}
                </Button>
              ))}
            </div>
            <Button variant="ghost" size="sm" disabled={!contacts.count} onClick={() => downloadCsv("household-contacts.csv", contacts.csv)}>
              <Download aria-hidden="true" />Export contacts ({contacts.count})
            </Button>
          </div>
          <label className="block text-sm">Show the next question
            <select className="mt-1 block w-full rounded-md border bg-background p-2" value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="all">To every household</option>
              <option value="attending">If anyone accepts an invitation</option>
              <option value="declined">If everyone declines every event</option>
            </select>
          </label>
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
          {waiting.length === 0 ? <p className="mt-3 text-sm">{data.households.length === 0 ? "Add guests to start collecting replies." : tracked.length === 0 ? "No households are invited to an event yet." : "Everyone has fully replied."}</p> : null}
          <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
            {waiting.map((h) => (
              <li key={h.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 text-sm">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{h.name}</span>
                  <span className="block text-xs text-muted-foreground">{statusByHousehold.get(h.id) === "partial" ? "Some replies still missing" : h.link_opened_at ? "Opened their link" : "Hasn't opened their link"}</span>
                </span>
                <Button variant="ghost" size="sm" aria-label={`Copy RSVP link for ${h.name}`} onClick={() => copyLink(h.name, h.rsvp_token)}>
                  <Copy aria-hidden="true" /> Copy link
                </Button>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border bg-card p-4" aria-label="Dietary needs">
          <h2 className="text-2xl">Dietary needs</h2>
          <p className="mt-1 text-sm text-muted-foreground">From guests who are attending, ready for your caterer.</p>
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
            const status = statusByHousehold.get(h.id);
            const statusLabel = status === "complete" ? "Replied" : status === "partial" ? "Partially replied"
              : status === "no-invitation" ? "No event invitation" : h.link_opened_at ? "Opened their link" : "Awaiting reply";
            const answers = data.questions.flatMap((q) => {
              const a = data.answers.find((x) => x.question_id === q.id && x.household_id === h.id)?.answer;
              return a ? [{ prompt: q.prompt, answer: a }] : [];
            });
            return (
              <li key={h.id} className="rounded-lg border bg-card p-4">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                  <h3 className="truncate font-sans text-base font-semibold">{h.name}</h3>
                  <span className="text-xs text-muted-foreground">{statusLabel}</span>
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
