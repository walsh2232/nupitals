import { Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { useWedding } from "@/hooks/use-wedding";
import { followUpsQuery, messagesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { isRsvpOpen, todayIso } from "@/lib/wedding-rules";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { ConfirmDelete } from "./ConfirmDelete";

export function FollowUps({ onPrepared }: { onPrepared?: (id: string) => void }) {
  const wedding = useWedding();
  const client = useQueryClient();
  const { data: reminders } = useSuspenseQuery(followUpsQuery(wedding.id));
  const [busy, setBusy] = useState(false);
  const now = Date.now();
  const canPrepare = wedding.published && isRsvpOpen(wedding.rsvp_deadline, todayIso(new Date(now)));
  const closedMessage = "Publish your site and reopen RSVPs before preparing this reminder.";
  const due = reminders.filter((r) => Date.parse(r.due_at) <= now);
  const refresh = () => client.invalidateQueries({ queryKey: followUpsQuery(wedding.id).queryKey });
  if (!onPrepared)
    return due.length ? (
      <Link
        className="block rounded-lg border bg-card p-4 text-primary underline"
        to="/dashboard/messages"
      >
        Review RSVP reminders due ({due.length})
      </Link>
    ) : null;

  async function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const date = new Date(String(data.get("time")));
    if (!Number.isFinite(date.getTime()) || date.getTime() < Date.now()) {
      toast.error("Choose a future time.");
      return;
    }
    setBusy(true);
    const { error } = await supabase
      .from("rsvp_followups")
      .insert({
        wedding_id: wedding.id,
        due_at: date.toISOString(),
        subject: String(data.get("subject")).trim(),
        body: String(data.get("body")).trim(),
      });
    if (error) toast.error("Couldn’t save the reminder. Check the subject and message.");
    else {
      form.reset();
      await refresh();
      toast.success("Reminder scheduled");
    }
    setBusy(false);
  }
  async function review(id: string, cancel: boolean) {
    setBusy(true);
    try {
      if (cancel) {
        const { error } = await supabase
          .from("rsvp_followups")
          .delete()
          .eq("id", id)
          .is("prepared_at", null)
          .select("id")
          .single();
        if (error) throw error;
        toast.success("Reminder cancelled");
      } else {
        const { data, error } = await supabase.rpc("prepare_followup", { reminder: id });
        if (error?.message === "rsvp_closed") {
          toast.error(closedMessage);
          return;
        }
        if (error) throw error;
        if (data) {
          await client.invalidateQueries({ queryKey: messagesQuery(wedding.id).queryKey });
          onPrepared?.(data);
          toast.success("Ready to share under Prepared messages");
        } else toast.success("Everyone has responded. Reminder complete.");
      }
    } catch {
      toast.error("This reminder is unavailable. Check the latest list and try again.");
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return (
    <section className="space-y-3 rounded-lg border bg-card p-5">
      <h2 className="text-3xl">RSVP reminders</h2>
      <p className="text-sm text-muted-foreground">
        Schedule a follow-up on your dashboard. When it’s due, prepare personal links for households
        still missing a reply and share them yourself.
      </p>
      <details>
        <summary className="cursor-pointer text-sm font-medium text-primary">
          Schedule a reminder
        </summary>
        <form onSubmit={schedule} className="mt-4 grid max-w-lg gap-3 text-sm">
          <label>
            Review time ({Intl.DateTimeFormat().resolvedOptions().timeZone})
            <Input type="datetime-local" required name="time" />
          </label>
          <label>
            Subject
            <Input
              name="subject"
              maxLength={200}
              required
              defaultValue="A quick reminder to RSVP"
            />
          </label>
          <label>
            Message
            <Textarea
              name="body"
              maxLength={4000}
              required
              defaultValue="We’d love to know if you can join us. Please complete your RSVP using your personal link below."
            />
          </label>
          <Button disabled={busy}>Save reminder</Button>
        </form>
      </details>
      {!canPrepare && due.length > 0 && <p className="text-sm text-muted-foreground">{closedMessage}</p>}
      <ul className="divide-y">
        {reminders.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2 py-3">
            <div className="min-w-0 flex-auto break-words">
              <p>{r.subject}</p>
              <time className="text-sm text-muted-foreground" dateTime={r.due_at}>
                {new Date(r.due_at).toLocaleString()}
              </time>
              <p className="whitespace-pre-line text-sm">{r.body}</p>
            </div>
            {Date.parse(r.due_at) <= now && (
              <Button disabled={busy || !canPrepare} size="sm" onClick={() => void review(r.id, false)}>
                Prepare pending replies
              </Button>
            )}
            <ConfirmDelete
              title="Cancel this reminder?"
              description="Remove the scheduled follow-up from your dashboard."
              actionLabel="Cancel reminder"
              onConfirm={() => void review(r.id, true)}
            >
              <Button disabled={busy} size="sm" variant="ghost">
                Cancel reminder
              </Button>
            </ConfirmDelete>
          </li>
        ))}
      </ul>
    </section>
  );
}
