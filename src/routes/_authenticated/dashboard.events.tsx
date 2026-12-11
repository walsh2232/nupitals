import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Copy, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useWedding } from "@/hooks/use-wedding";
import { downloadCsv, guestDataQuery, guestFullName } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { formatEventTime, fromLocalInput, toLocalInput } from "@/lib/site-types";
import { directionsUrl, eventCalendar, matchesSearch, parseUniqueOptions, toCsv } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/events")({
  head: () => ({ meta: [
    { title: "Events — Everly" },
    { name: "description", content: "Manage the time, venue and invitations for each wedding event." },
    { property: "og:title", content: "Events — Everly" },
    { property: "og:description", content: "Manage the time, venue and invitations for each wedding event." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: EventsPage,
});

interface EventDraft {
  id: string | null;
  name: string;
  startsAt: string;
  venue: string;
  address: string;
  description: string;
  meals: string;
  inviteAll: boolean;
  guestIds: string[];
}

function EventsPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(guestDataQuery(wedding.id));
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [guestSearch, setGuestSearch] = useState("");
  const matchingGuests = data.guests.filter((g) => matchesSearch(guestFullName(g), guestSearch));
  const refresh = () => queryClient.invalidateQueries({ queryKey: guestDataQuery(wedding.id).queryKey });

  function openDraft(next: EventDraft) {
    setGuestSearch("");
    setDraft(next);
  }

  function selectMatchingGuests(selected: boolean) {
    if (!draft) return;
    const matchingIds = new Set(matchingGuests.map((g) => g.id));
    const guestIds = selected ? [...new Set([...draft.guestIds, ...matchingIds])] : draft.guestIds.filter((id) => !matchingIds.has(id));
    setDraft({ ...draft, guestIds });
  }

  function exportSchedule() {
    downloadCsv("event-schedule.csv", toCsv([
      ["Event", "Venue date and time", "Venue", "Address", "Details", "Meal choices"],
      ...data.events.map((ev) => [ev.name, formatEventTime(ev.starts_at), ev.venue, ev.address, ev.description, ev.meal_options.join(", ")]),
    ]));
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const values = {
        name: draft.name.trim(),
        starts_at: fromLocalInput(draft.startsAt),
        venue: draft.venue.trim(),
        address: draft.address.trim(),
        description: draft.description.trim(),
        meal_options: parseUniqueOptions(draft.meals),
        invite_all: draft.inviteAll,
      };
      let eventId = draft.id;
      if (eventId) {
        const { error } = await supabase.from("events").update(values).eq("id", eventId);
        if (error) throw error;
      } else {
        const { data: created, error } = await supabase
          .from("events")
          .insert({ ...values, wedding_id: wedding.id, position: data.events.length })
          .select("id")
          .single();
        if (error) throw error;
        eventId = created.id;
      }
      const { error: delError } = await supabase.from("event_invites").delete().eq("event_id", eventId);
      if (delError) throw delError;
      if (!draft.inviteAll && draft.guestIds.length > 0) {
        const id = eventId;
        const { error } = await supabase.from("event_invites").insert(draft.guestIds.map((guest_id) => ({ wedding_id: wedding.id, event_id: id, guest_id })));
        if (error) throw error;
      }
      await refresh();
      setDraft(null);
      toast.success("Event saved");
    } catch {
      toast.error("We couldn't save this event. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) toast.error("We couldn't delete this event.");
    await refresh();
  }

  const blank: EventDraft = { id: null, name: "", startsAt: wedding.wedding_date ? `${wedding.wedding_date}T16:00` : "", venue: "", address: "", description: "", meals: "", inviteAll: true, guestIds: [] };

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-4xl">Events</h1>
          <p className="text-sm text-muted-foreground">Events appear on your Schedule page and in your guests' RSVP.</p>
        </div>
        <Button onClick={() => openDraft(blank)}>
          <Plus aria-hidden="true" /> Add event
        </Button>
      </div>
      {data.events.length > 0 ? <Button className="mt-4" variant="outline" size="sm" onClick={exportSchedule}>
        <Download aria-hidden="true" /> Export schedule
      </Button> : null}

      <ul className="mt-6 space-y-3">
        {data.events.map((ev) => {
          const invited = ev.invite_all ? data.guests.length : data.invites.filter((i) => i.event_id === ev.id).length;
          const eventDraft: EventDraft = {
            id: ev.id, name: ev.name, startsAt: toLocalInput(ev.starts_at), venue: ev.venue,
            address: ev.address, description: ev.description, meals: ev.meal_options.join(", "), inviteAll: ev.invite_all,
            guestIds: data.invites.filter((i) => i.event_id === ev.id).map((i) => i.guest_id),
          };
          const calendar = eventCalendar({
            id: ev.id, name: ev.name, startsAt: ev.starts_at, venue: ev.venue, address: ev.address, description: ev.description,
          }, `${wedding.partner_one} & ${wedding.partner_two}`);
          const map = directionsUrl(ev.venue, ev.address);
          return (
            <li key={ev.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border bg-card p-4">
              <div className="min-w-0">
                <h2 className="text-2xl">{ev.name}</h2>
                <p className="text-sm text-muted-foreground">{formatEventTime(ev.starts_at)}</p>
                {ev.venue ? <p className="text-sm text-muted-foreground">{ev.venue}</p> : null}
                <p className="mt-2 text-sm">
                  {ev.invite_all ? "All guests invited" : `${invited} guests invited`}
                  {ev.meal_options.length > 0 ? ` · Meals: ${ev.meal_options.join(", ")}` : ""}
                </p>
                {calendar || map ? <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {calendar ? <a className="underline" href={calendar.ics} download={calendar.filename}>Download calendar event</a> : null}
                  {map ? <a className="underline" href={map} target="_blank" rel="noreferrer">Open venue map</a> : null}
                </div> : null}
              </div>
              <div className="flex shrink-0 gap-0.5">
                <Button variant="ghost" size="icon" aria-label={`Duplicate ${ev.name}`} onClick={() => openDraft({ ...eventDraft, id: null, name: `${ev.name} (copy)` })}>
                  <Copy />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${ev.name}`}
                  onClick={() => openDraft(eventDraft)}
                >
                  <Pencil />
                </Button>
                <ConfirmDelete title={`Delete ${ev.name}?`} description="This also removes the replies guests sent for this event." onConfirm={() => void remove(ev.id)}>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${ev.name}`}>
                    <Trash2 />
                  </Button>
                </ConfirmDelete>
              </div>
            </li>
          );
        })}
        {data.events.length === 0 ? <li className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">No events yet. Add your ceremony to get started.</li> : null}
      </ul>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit event" : "Add event"}</DialogTitle>
            <DialogDescription>Welcome dinner, ceremony, reception, brunch: add each part of your celebration.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <form onSubmit={onSave} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="ev-name">Event name</Label>
                <Input id="ev-name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ev-start">Date and time (at the venue)</Label>
                <Input id="ev-start" type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="ev-venue">Venue</Label>
                  <Input id="ev-venue" value={draft.venue} onChange={(e) => setDraft({ ...draft, venue: e.target.value })} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="ev-address">Address</Label>
                  <Input id="ev-address" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="ev-desc">Details (dress code, parking)</Label>
                <Textarea id="ev-desc" rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ev-meals">Meal choices (comma separated, optional)</Label>
                <Input id="ev-meals" placeholder="Beef, Fish, Vegetarian" value={draft.meals} onChange={(e) => setDraft({ ...draft, meals: e.target.value })} />
              </div>
              <label className="flex items-center gap-3 text-sm">
                <Switch checked={draft.inviteAll} onCheckedChange={(v) => setDraft({ ...draft, inviteAll: v })} /> Invite all guests
              </label>
              {!draft.inviteAll ? (
                <fieldset className="space-y-2 rounded-md border p-3">
                  <legend className="px-1 text-sm font-medium">Who is invited?</legend>
                  {data.guests.length === 0 ? <p className="text-sm text-muted-foreground">Add guests first, then choose who is invited.</p> : null}
                  {data.guests.length > 0 ? <>
                    <Input aria-label="Find guests to invite" placeholder="Find guests by name" value={guestSearch} onChange={(e) => setGuestSearch(e.target.value)} />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" variant="outline" size="sm" disabled={matchingGuests.length === 0} onClick={() => selectMatchingGuests(true)}>Select shown</Button>
                      <Button type="button" variant="outline" size="sm" disabled={matchingGuests.length === 0} onClick={() => selectMatchingGuests(false)}>Clear shown</Button>
                      <p role="status" className="text-sm text-muted-foreground">{draft.guestIds.length} selected</p>
                    </div>
                    {matchingGuests.length === 0 ? <p className="text-sm text-muted-foreground">No guests match your search.</p> : null}
                  </> : null}
                  <div className="max-h-44 space-y-1 overflow-y-auto">
                    {matchingGuests.map((g) => (
                      <label key={g.id} className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={draft.guestIds.includes(g.id)}
                          onCheckedChange={(v) => setDraft({ ...draft, guestIds: v === true ? [...draft.guestIds, g.id] : draft.guestIds.filter((id) => id !== g.id) })}
                        />
                        {guestFullName(g)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
