import { FollowUps } from "@/components/FollowUps";
import { InvitationCard } from "@/components/InvitationCard";
import { GuestEmailPreview } from "@/components/GuestEmailPreview";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Copy, Share2 } from "lucide-react";
import { useState, type CSSProperties, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useWedding } from "@/hooks/use-wedding";
import { guestDataQuery, messagesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { formatWeddingDate } from "@/lib/site-types";
import { themeStyle } from "@/lib/themes";
import { householdEmailReadiness, selectAudience } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/messages")({
  head: () => ({ meta: [
    { title: "Invites — Nupitals" },
    { name: "description", content: "Prepare wedding save the dates, invitations and personal RSVP links." },
    { property: "og:title", content: "Invites — Nupitals" },
    { property: "og:description", content: "Prepare wedding save the dates, invitations and personal RSVP links." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: MessagesPage,
});

type Kind = "save_the_date" | "invitation" | "update";

const KINDS: { id: Kind; label: string; heading: string }[] = [
  { id: "save_the_date", label: "Save the date", heading: "Save the date" },
  { id: "invitation", label: "Invitation", heading: "You're invited" },
  { id: "update", label: "Update", heading: "A note from us" },
];

function MessagesPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(guestDataQuery(wedding.id));
  const { data: history } = useSuspenseQuery(messagesQuery(wedding.id));
  const names = `${wedding.partner_one} & ${wedding.partner_two}`;
  const defaults: Record<Kind, { subject: string; body: string }> = {
    save_the_date: { subject: `Save the date: ${names}`, body: `We're getting married! Please save ${formatWeddingDate(wedding.wedding_date)}. A formal invitation will follow.` },
    invitation: { subject: `You're invited to the wedding of ${names}`, body: "Together with our families, we invite you to celebrate our wedding. Please reply using your personal link below." },
    update: { subject: `An update from ${names}`, body: "" },
  };
  const [kind, setKind] = useState<Kind>("save_the_date");
  const [subject, setSubject] = useState(defaults.save_the_date.subject);
  const [body, setBody] = useState(defaults.save_the_date.body);
  const [audience, setAudience] = useState("all");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [unsharedOnly, setUnsharedOnly] = useState(false);
  const households = new Map(data.households.map((h) => [h.id, h]));
  const tags = [...new Set(data.guests.flatMap((g) => g.tags))].sort();
  const recipients = selectAudience(audience, data.households, data.guests, data);
  const readiness = householdEmailReadiness(recipients, data.households, data.guests);
  const heading = KINDS.find((k) => k.id === kind)?.heading ?? "";
  const linkFor = (token: string) => `${window.location.origin}/w/${wedding.slug}/rsvp?t=${token}`;

  function selectBatch(id: string | null) {
    setOpenId(id);
    setSearch("");
    setUnsharedOnly(false);
  }

  function pickKind(next: Kind) {
    setKind(next);
    setSubject(defaults[next].subject);
    setBody(defaults[next].body);
  }

  async function onPrepare(e: FormEvent) {
    e.preventDefault();
    if (recipients.length === 0) {
      toast.error("No households match this audience yet.");
      return;
    }
    setBusy(true);
    try {
      const { data: messageId, error } = await supabase.rpc("prepare_household_messages", {
        site: wedding.id,
        draft: { kind, subject: subject.trim(), body: body.trim(), audience },
        recipients,
      });
      if (error) throw error;
      await queryClient.invalidateQueries({ queryKey: messagesQuery(wedding.id).queryKey });
      selectBatch(messageId);
      toast.success(`Prepared for ${recipients.length} households. Copy each personal link below.`);
    } catch {
      toast.error("We couldn't prepare this message. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function recordShared(id: string, shared: boolean) {
    const { error } = await supabase.from("message_recipients")
      .update({ shared_at: shared ? new Date().toISOString() : null })
      .eq("id", id).eq("wedding_id", wedding.id).select("id").single();
    if (error) toast.error("Couldn’t update sharing status.");
    else await queryClient.invalidateQueries({ queryKey: messagesQuery(wedding.id).queryKey });
  }

  async function shareMessage(token: string, message: { subject: string; body: string }) {
    try {
      await navigator.share({ title: message.subject, text: message.subject + "\n\n" + message.body, url: linkFor(token) });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        toast.error("Sharing is unavailable. Use Copy message instead.");
      }
    }
  }

  async function copyText(householdId: string, message: { subject: string; body: string }) {
    const h = data.households.find((x) => x.id === householdId);
    if (!h) return;
    try { await navigator.clipboard.writeText(`${message.subject}\n\n${message.body}\n\nRSVP: ${linkFor(h.rsvp_token)}`);
    } catch { toast.error("Copy failed. Open the QR card to share it."); return; }
    toast.success(`Message for ${h.name} copied`);
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-4xl">Invites and messages</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Write a save the date, invitation or update. Each household gets a personal link that opens their own RSVP. Copy a message, share a link or print a personal QR card for each household. No emails are sent.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={onPrepare} className="space-y-4 rounded-lg border bg-card p-4">
          <div className="flex gap-1 rounded-full border p-1" role="radiogroup" aria-label="Message type">
            {KINDS.map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => pickKind(k.id)} className={`flex-1 rounded-full py-1.5 text-sm ${kind === k.id ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
                {k.label}
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <Label htmlFor="msg-subject">Subject</Label>
            <Input id="msg-subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="msg-body">Message</Label>
            <Textarea id="msg-body" rows={5} required value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="msg-audience">Who is it for?</Label>
            <select id="msg-audience" aria-describedby="email-readiness" className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm" value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="all">All guests</option>
              <option value="pending">Households with an outstanding RSVP</option>
              {data.events.map((event) => (
                <optgroup key={event.id} label={event.name}>
                  <option value={"invited:" + event.id}>Invited to {event.name}</option>
                  <option value={"attending:" + event.id}>Attending {event.name}</option>
                  <option value={"waiting:" + event.id}>Awaiting reply for {event.name}</option>
                </optgroup>
              ))}
              {tags.map((t) => (
                <option key={t} value={`tag:${t}`}>
                  Label: {t}
                </option>
              ))}
            </select>
            <div id="email-readiness" className="text-xs text-muted-foreground" role="status">
              <p>{recipients.length} {recipients.length === 1 ? "household" : "households"} · Email readiness: {readiness.ready} ready, {readiness.missing} missing, {readiness.malformed} malformed, {readiness.ambiguous} shared across households.</p>
              {readiness.missing + readiness.malformed + readiness.ambiguous > 0 && (
                <p><Link to="/dashboard/guests" className="text-primary underline underline-offset-4">Edit guests</Link> to review email issues. You can still prepare links and QR cards for everyone.</p>
              )}
            </div>
          </div>
          <Button type="submit" disabled={busy}>
            {busy ? "Preparing…" : "Prepare personal links"}
          </Button>
        </form>

        <div aria-label="Message preview" style={themeStyle(wedding.theme, wedding.accent, wedding.font_pair) as CSSProperties} className="rounded-lg border border-w-border bg-w-bg p-8 text-center font-w-body text-w-fg">
          <p className="text-xs tracking-[0.3em] uppercase text-w-accent">{heading}</p>
          <p className="mt-4 font-w-display text-5xl leading-none">{names}</p>
          <p className="mt-4 text-xs tracking-[0.25em] uppercase text-w-muted">
            {formatWeddingDate(wedding.wedding_date)}
            {wedding.location ? ` · ${wedding.location}` : ""}
          </p>
          <p className="mx-auto mt-6 max-w-sm whitespace-pre-line">{body}</p>
          <span className="mt-6 inline-block rounded-full bg-w-accent px-6 py-2 text-xs tracking-[0.2em] uppercase text-w-accent-fg">{kind === "save_the_date" ? "View our website" : "RSVP"}</span>
        </div>
      </div>

      <FollowUps onPrepared={selectBatch} />
      <section>
        <h2 className="text-3xl">Prepared messages</h2>
        {history.messages.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nothing prepared yet.</p> : null}
        <ul className="mt-3 space-y-3">
          {history.messages.map((m) => {
            const rows = history.recipients.filter((r) => r.message_id === m.id);
            const opened = rows.filter((r) => households.get(r.household_id)?.link_opened_at).length;
            const open = openId === m.id;
            const visible = open ? rows.filter((r) => {
              const h = households.get(r.household_id);
              return h && (!unsharedOnly || !r.shared_at) &&
                [h.name, r.email].some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()));
            }) : [];
            return (
              <li key={m.id} className="rounded-lg border bg-card p-4">
                <button type="button" className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left" aria-expanded={open} onClick={() => selectBatch(open ? null : m.id)}>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{m.subject}</span>
                    <span className="text-sm text-muted-foreground">
                      {new Date(m.created_at).toLocaleDateString()} · {rows.length} households · {rows.filter((r) => r.shared_at).length} marked shared · {opened} opened their link
                    </span>
                  </span>
                  <span className="text-sm text-primary underline underline-offset-4">{open ? "Hide" : "Show"}</span>
                </button>
                {open ? (
                  <div className="mt-4">
                    <div className="flex flex-wrap items-center gap-3 text-sm">
                      <Input className="max-w-xs" type="search" placeholder="Search household or email" aria-label="Search household or email" value={search} onChange={(e) => setSearch(e.target.value)} />
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={unsharedOnly} onChange={(e) => setUnsharedOnly(e.target.checked)} />
                        Only show unshared messages
                      </label>
                    </div>
                    {!visible.length && <p className="mt-3 text-sm text-muted-foreground" role="status">No matching households.</p>}
                    <ul className="mt-3 divide-y border-t">
                      {visible.map((r) => {
                        const h = households.get(r.household_id);
                        if (!h) return null;
                        return (
                          <li key={r.id} className="grid xl:grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 text-sm">
                            <span className="min-w-0">
                              <span className="block truncate">{h.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {r.email ?? "No email on file"} · {h.responded_at ? "Submitted a reply" : h.link_opened_at ? "Opened" : "Not opened"}
                              </span>
                            </span>
                            <div className="flex flex-wrap gap-2">
                              <label className="flex items-center gap-1">
                                <input type="checkbox" checked={!!r.shared_at} onChange={(e) => void recordShared(r.id, e.target.checked)}/>
                                {r.shared_at ? "Shared " + new Date(r.shared_at).toLocaleDateString() : "Mark shared"}
                              </label>
                              {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                                <Button variant="outline" size="sm" onClick={() => void shareMessage(h.rsvp_token, m)}>
                                  <Share2 aria-hidden="true" /> Share
                                </Button>
                              )}
                              <GuestEmailPreview subject={m.subject} body={m.body} household={h.name} slug={wedding.slug} token={h.rsvp_token} />
                              <InvitationCard household={h.name} url={linkFor(h.rsvp_token)} heading={KINDS.find((k) => k.id === m.kind)?.heading ?? "Invitation"} subject={m.subject} body={m.body} />
                            <Button variant="outline" size="sm" onClick={() => copyText(h.id, m)}>
                              <Copy aria-hidden="true" /> Copy message
                            </Button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
