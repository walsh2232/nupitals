import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Download, Link2, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWedding } from "@/hooks/use-wedding";
import { downloadCsv, guestDataQuery, guestFullName } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { mapGuestCsv, matchesSearch, parseUniqueOptions, toCsv } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/guests")({
  head: () => ({ meta: [
    { title: "Guests — Everly" },
    { name: "description", content: "Manage your wedding guest list and households." },
    { property: "og:title", content: "Guests — Everly" },
    { property: "og:description", content: "Manage your wedding guest list and households." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: GuestsPage,
});

interface GuestDraft {
  id: string | null;
  firstName: string;
  lastName: string;
  email: string;
  tags: string;
  isChild: boolean;
  isPlusOne: boolean;
}

interface HouseholdDraft {
  id: string | null;
  name: string;
  guests: GuestDraft[];
}

const emptyGuest = (): GuestDraft => ({ id: null, firstName: "", lastName: "", email: "", tags: "", isChild: false, isPlusOne: false });

function GuestsPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(guestDataQuery(wedding.id));
  const [draft, setDraft] = useState<HouseholdDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [tag, setTag] = useState("");
  const [kind, setKind] = useState("all");
  const [sort, setSort] = useState("name");
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => queryClient.invalidateQueries({ queryKey: guestDataQuery(wedding.id).queryKey });
  const allTags = [...new Set(data.guests.flatMap((g) => g.tags))].sort();
  const filtered = Boolean(search.trim() || tag || kind !== "all");
  const households = data.households
    .map((h) => ({ household: h, guests: data.guests.filter((g) => g.household_id === h.id) }))
    .filter(({ household, guests }) => {
      if (!filtered) return true;
      const matchesHousehold = matchesSearch(household.name, search);
      if (matchesHousehold && !tag && kind === "all") return true;
      return guests.some((g) => {
        const matchesKind = kind === "all" || (kind === "child" && g.is_child) ||
          (kind === "plus-one" && g.is_plus_one) || (kind === "adult" && !g.is_child);
        return matchesKind && (!tag || g.tags.includes(tag)) &&
          (matchesHousehold || matchesSearch(guestFullName(g), search) || (g.email && matchesSearch(g.email, search)));
      });
    })
    .sort((a, b) => (sort === "size" ? b.guests.length - a.guests.length : 0) || a.household.name.localeCompare(b.household.name, "en"));

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const rows = draft.guests.filter((g) => g.firstName.trim() || g.lastName.trim() || g.isPlusOne);
    if (rows.length === 0) {
      toast.error("Add at least one guest.");
      return;
    }
    setSaving(true);
    try {
      const first = rows[0]!;
      const name = draft.name.trim() || `${first.firstName} ${first.lastName}`.trim() || "Guest";
      let householdId = draft.id;
      if (householdId) {
        const { error } = await supabase.from("households").update({ name }).eq("id", householdId);
        if (error) throw error;
      } else {
        const { data: created, error } = await supabase.from("households").insert({ wedding_id: wedding.id, name }).select("id").single();
        if (error) throw error;
        householdId = created.id;
      }
      const keep = new Set(rows.flatMap((g) => (g.id ? [g.id] : [])));
      const removed = data.guests.filter((g) => g.household_id === householdId && !keep.has(g.id)).map((g) => g.id);
      if (removed.length > 0) {
        const { error } = await supabase.from("guests").delete().in("id", removed);
        if (error) throw error;
      }
      for (const g of rows) {
        const values = { first_name: g.firstName.trim(), last_name: g.lastName.trim(), email: g.email.trim() || null, tags: parseUniqueOptions(g.tags), is_child: g.isChild, is_plus_one: g.isPlusOne };
        const { error } = g.id ? await supabase.from("guests").update(values).eq("id", g.id) : await supabase.from("guests").insert({ ...values, wedding_id: wedding.id, household_id: householdId });
        if (error) throw error;
      }
      await refresh();
      setDraft(null);
      toast.success("Guests saved");
    } catch {
      toast.error("We couldn't save these guests. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function removeHousehold(id: string) {
    const { error } = await supabase.from("households").delete().eq("id", id);
    if (error) toast.error("We couldn't delete this household.");
    await refresh();
  }

  async function onImport(file: File | undefined) {
    if (!file) return;
    try {
      const imported = mapGuestCsv(await file.text());
      if (imported.length === 0) {
        toast.error("We found no guests. The first row needs headings such as First name, Last name, Email, Household, Tags.");
        return;
      }
      const names = [...new Set(imported.map((g) => g.household))];
      const { data: created, error } = await supabase
        .from("households")
        .insert(names.map((name) => ({ wedding_id: wedding.id, name })))
        .select("id,name");
      if (error) throw error;
      const idByName = new Map(created.map((h) => [h.name, h.id]));
      const rows = imported.flatMap((g) => {
        const household_id = idByName.get(g.household);
        return household_id ? [{ wedding_id: wedding.id, household_id, first_name: g.firstName, last_name: g.lastName, email: g.email, tags: g.tags }] : [];
      });
      for (let i = 0; i < rows.length; i += 500) {
        const { error: e2 } = await supabase.from("guests").insert(rows.slice(i, i + 500));
        if (e2) throw e2;
      }
      await refresh();
      toast.success(`Imported ${rows.length} guests in ${names.length} households`);
    } catch {
      toast.error("We couldn't read that file. Please save your spreadsheet as CSV and try again.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function onExport(visibleOnly = false) {
    const rows: (string | null)[][] = [["First name", "Last name", "Email", "Household", "Tags", "Child", "Plus-one"]];
    for (const g of visibleOnly ? households.flatMap((group) => group.guests) : data.guests) {
      const h = data.households.find((x) => x.id === g.household_id);
      rows.push([g.first_name, g.last_name, g.email, h?.name ?? "", g.tags.join(";"), g.is_child ? "yes" : "", g.is_plus_one ? "yes" : ""]);
    }
    downloadCsv(visibleOnly ? "visible-households.csv" : "guest-list.csv", toCsv(rows));
  }

  async function copyLink(token: string) {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/w/${wedding.slug}/rsvp?t=${token}`);
      toast.success("Personal RSVP link copied");
    } catch {
      toast.error("Couldn't copy the RSVP link. Check your browser's clipboard permissions and try again.");
    }
  }

  const patchGuest = (i: number, patch: Partial<GuestDraft>) => setDraft((d) => (d ? { ...d, guests: d.guests.map((g, j) => (j === i ? { ...g, ...patch } : g)) } : d));

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-4xl">Guests</h1>
          <p className="text-sm text-muted-foreground">
            {data.guests.length} guests in {data.households.length} households
          </p>
        </div>
        <Button onClick={() => setDraft({ id: null, name: "", guests: [emptyGuest()] })}>
          <Plus aria-hidden="true" /> Add guests
        </Button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Input aria-label="Search guests" placeholder="Search by name or email" className="w-full sm:w-64" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select aria-label="Filter by label" className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={tag} onChange={(e) => setTag(e.target.value)}>
          <option value="">All labels</option>
          {allTags.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select aria-label="Filter by guest type" className="h-9 rounded-md border bg-background px-3 text-sm" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="all">All guest types</option>
          <option value="adult">Adults</option>
          <option value="child">Children</option>
          <option value="plus-one">Plus-ones</option>
        </select>
        <select aria-label="Sort households" className="h-9 rounded-md border bg-background px-3 text-sm" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="name">Household name</option>
          <option value="size">Largest household</option>
        </select>
        {filtered ? <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setTag(""); setKind("all"); }}>Clear filters</Button> : null}
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Import a guest spreadsheet (CSV)" onChange={(e) => void onImport(e.target.files?.[0])} />
        <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload aria-hidden="true" /> Import spreadsheet
        </Button>
        <Button variant="outline" size="sm" onClick={() => onExport()} disabled={data.guests.length === 0}>
          <Download aria-hidden="true" /> Export
        </Button>
        {filtered ? <Button variant="outline" size="sm" onClick={() => onExport(true)} disabled={!households.some((group) => group.guests.length)}>Export shown households</Button> : null}
      </div>
      {filtered ? <p role="status" className="mt-2 text-sm text-muted-foreground">Showing {households.length} of {data.households.length} households</p> : null}

      {data.households.length === 0 ? (
        <div className="mt-8 rounded-lg border border-dashed p-10 text-center">
          <h2 className="text-2xl">No guests yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Add guests one household at a time, or import a spreadsheet saved as CSV with the headings First name, Last name, Email, Household and Tags.</p>
        </div>
      ) : (
        <ul className="mt-6 space-y-3">
          {households.map(({ household, guests }) => (
            <li key={household.id} className="rounded-lg border bg-card p-4">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                <div className="min-w-0">
                  <h2 className="truncate font-sans text-base font-semibold">{household.name}</h2>
                  <p className="text-xs text-muted-foreground">{household.responded_at ? "Replied" : household.link_opened_at ? "Opened their link" : "Awaiting reply"}</p>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <Button variant="ghost" size="icon" aria-label={`Copy RSVP link for ${household.name}`} onClick={() => void copyLink(household.rsvp_token)}>
                    <Link2 />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit ${household.name}`}
                    onClick={() =>
                      setDraft({
                        id: household.id,
                        name: household.name,
                        guests: guests.map((g) => ({ id: g.id, firstName: g.first_name, lastName: g.last_name, email: g.email ?? "", tags: g.tags.join(", "), isChild: g.is_child, isPlusOne: g.is_plus_one })),
                      })
                    }
                  >
                    <Pencil />
                  </Button>
                  <ConfirmDelete title={`Delete ${household.name}?`} description="This removes these guests and any replies they have sent." onConfirm={() => void removeHousehold(household.id)}>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${household.name}`}>
                      <Trash2 />
                    </Button>
                  </ConfirmDelete>
                </div>
              </div>
              <ul className="mt-2 space-y-1">
                {guests.map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                    <span>{guestFullName(g)}</span>
                    {g.email ? <span className="text-muted-foreground">{g.email}</span> : null}
                    {g.is_child ? <Badge variant="secondary">Child</Badge> : null}
                    {g.is_plus_one ? <Badge variant="secondary">Plus-one</Badge> : null}
                    {g.tags.map((t) => (
                      <Badge key={t} variant="outline">
                        {t}
                      </Badge>
                    ))}
                  </li>
                ))}
              </ul>
            </li>
          ))}
          {households.length === 0 ? <li className="py-8 text-center text-sm text-muted-foreground">No guests match your search.</li> : null}
        </ul>
      )}

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Edit household" : "Add guests"}</DialogTitle>
            <DialogDescription>A household is a group invited together, such as a couple or a family. They reply together.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <form onSubmit={onSave} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="household-name">Household name (optional)</Label>
                <Input id="household-name" placeholder="The Johnson family" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              </div>
              {draft.guests.map((g, i) => (
                <fieldset key={i} className="space-y-3 rounded-md border p-3">
                  <legend className="px-1 text-sm font-medium">Guest {i + 1}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor={`g-first-${i}`}>First name</Label>
                      <Input id={`g-first-${i}`} value={g.firstName} onChange={(e) => patchGuest(i, { firstName: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`g-last-${i}`}>Last name</Label>
                      <Input id={`g-last-${i}`} value={g.lastName} onChange={(e) => patchGuest(i, { lastName: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`g-email-${i}`}>Email (optional)</Label>
                      <Input id={`g-email-${i}`} type="email" value={g.email} onChange={(e) => patchGuest(i, { email: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`g-tags-${i}`}>Labels (comma separated)</Label>
                      <Input id={`g-tags-${i}`} placeholder="family, friends" value={g.tags} onChange={(e) => patchGuest(i, { tags: e.target.value })} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <Checkbox checked={g.isChild} onCheckedChange={(v) => patchGuest(i, { isChild: v === true })} /> Child
                    </label>
                    <label className="flex items-center gap-2">
                      <Checkbox checked={g.isPlusOne} onCheckedChange={(v) => patchGuest(i, { isPlusOne: v === true })} /> Plus-one (they can fill in the name)
                    </label>
                    {draft.guests.length > 1 ? (
                      <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => setDraft({ ...draft, guests: draft.guests.filter((_, j) => j !== i) })}>
                        <Trash2 aria-hidden="true" /> Remove
                      </Button>
                    ) : null}
                  </div>
                </fieldset>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft({ ...draft, guests: [...draft.guests, emptyGuest()] })}>
                <Plus aria-hidden="true" /> Add another person
              </Button>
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
