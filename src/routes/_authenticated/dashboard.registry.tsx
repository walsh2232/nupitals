import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Download, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { ThankYouDraft } from "@/components/ThankYouDraft";
import { Stat } from "@/components/Stat";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { downloadCsv, pagesQuery, registryQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";
import { signPhotoPaths, uploadPhoto } from "@/lib/photos";
import { CURRENCIES, formatMoney, giftSummary, giftsCsv, isSafeLink, parseMoney, registryProgress } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/registry")({
  head: () => ({ meta: [
    { title: "Registry — Nupitals" },
    { name: "description", content: "Build your gift registry and funds, see what guests are giving and keep track of thank-you notes." },
    { property: "og:title", content: "Registry — Nupitals" },
    { property: "og:description", content: "Build your gift registry and funds, see what guests are giving and keep track of thank-you notes." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: RegistryPage,
});

type Item = Tables<"registry_items">;
type GiftRow = Tables<"gifts">;

interface ItemDraft {
  id: string | null;
  kind: "gift" | "fund";
  title: string;
  description: string;
  url: string;
  price: string;
  quantity: string;
  paymentNote: string;
  photoPath: string | null;
}

interface GiftDraft {
  id: string | null;
  itemId: string;
  title: string;
  giverName: string;
  giverEmail: string;
  amount: string;
  message: string;
}

const money = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(cents % 100 === 0 ? 0 : 2));
const NO_ITEM = "none";

function RegistryPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(registryQuery(wedding.id));
  const { data: pages } = useSuspenseQuery(pagesQuery(wedding.id));
  const page = pages.find((p) => p.type === "registry");
  const [draft, setDraft] = useState<ItemDraft | null>(null);
  const [giftDraft, setGiftDraft] = useState<GiftDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [onlyUnthanked, setOnlyUnthanked] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: registryQuery(wedding.id).queryKey });
  const currency = wedding.currency;
  const summary = giftSummary(data.gifts);

  const photoKey = [...data.items.map((i) => i.photo_path ?? ""), draft?.photoPath ?? ""].filter(Boolean).join("|");
  useEffect(() => {
    let live = true;
    signPhotoPaths(photoKey ? photoKey.split("|") : [])
      .then((signed) => live && setUrls(signed))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [photoKey]);

  const hasAmounts = wedding.budget_cents !== null || data.items.some(i => i.price_cents !== null) || data.gifts.some((g) => g.amount_cents !== null);

  async function setCurrency(value: string) {
    const { error } = await supabase.from("weddings").update({ currency: value }).eq("id", wedding.id);
    if (error) {
      const locked = error.message.includes("currency_locked") || error.message.includes("vendor_quotes_currency_fkey");
      toast.error(locked ? "Budget amounts, expenses and vendor quotes lock your currency." : "We couldn’t change currency.");
    }
    await queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey });
  }

  async function setVisible(visible: boolean) {
    if (!page) return;
    const { error } = await supabase.from("site_pages").update({ visible }).eq("id", page.id);
    if (error) toast.error("We couldn't change that. Please try again.");
    else toast.success(visible ? "Guests can now see your registry" : "Your registry is hidden from guests");
    await queryClient.invalidateQueries({ queryKey: pagesQuery(wedding.id).queryKey });
  }

  async function saveItem(e: FormEvent) {
    e.preventDefault();
    if (!draft) return;
    const url = draft.url.trim();
    if (url && !isSafeLink(url)) {
      toast.error("Links need to start with https://");
      return;
    }
    const price = draft.price.trim() ? parseMoney(draft.price) : null;
    if (draft.price.trim() && price === null) {
      toast.error("Enter the amount as a number, for example 120 or 49.99.");
      return;
    }
    const quantity = draft.kind === "gift" ? Math.floor(Number(draft.quantity)) : 1;
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 999) {
      toast.error("Quantity needs to be between 1 and 999.");
      return;
    }
    setSaving(true);
    try {
      const values = { kind: draft.kind, title: draft.title.trim(), description: draft.description.trim(), url, price_cents: price, quantity, payment_note: draft.kind === "fund" ? draft.paymentNote.trim() : "", photo_path: draft.photoPath };
      const { error } = draft.id
        ? await supabase.from("registry_items").update(values).eq("id", draft.id)
        : await supabase.from("registry_items").insert({ ...values, wedding_id: wedding.id, position: data.items.length });
      if (error) throw error;
      await refresh();
      setDraft(null);
      toast.success(draft.kind === "fund" ? "Fund saved" : "Gift saved");
    } catch {
      toast.error("We couldn't save this. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function addPhoto(file: File | undefined) {
    if (!file || !draft) return;
    setUploading(true);
    try {
      const path = await uploadPhoto(wedding.id, file);
      setDraft((d) => (d ? { ...d, photoPath: path } : d));
    } catch {
      toast.error("We couldn't add that photo. Use a JPG, PNG or WebP under 8 MB.");
    } finally {
      setUploading(false);
    }
  }

  async function removeItem(id: string) {
    const { error } = await supabase.from("registry_items").delete().eq("id", id);
    if (error) toast.error("We couldn't delete this.");
    await refresh();
  }

  async function move(index: number, by: number) {
    const ids = data.items.map((i) => i.id);
    const [moved] = ids.splice(index, 1);
    if (!moved) return;
    ids.splice(index + by, 0, moved);
    const { error } = await supabase.rpc("save_registry_order", { site: wedding.id, ordered: ids });
    if (error) toast.error("We couldn't change the order. Please try again.");
    await refresh();
  }

  async function saveGift(e: FormEvent) {
    e.preventDefault();
    if (!giftDraft) return;
    const item = data.items.find((i) => i.id === giftDraft.itemId);
    const amount = giftDraft.amount.trim() ? parseMoney(giftDraft.amount) : null;
    if (giftDraft.amount.trim() && (amount === null || amount < 1)) {
      toast.error("Enter the amount as a number, for example 100.");
      return;
    }
    setSaving(true);
    try {
      const values = {
        item_id: item?.id ?? null,
        title: item ? item.title : giftDraft.title.trim(),
        kind: item ? item.kind : "other",
        giver_name: giftDraft.giverName.trim(),
        giver_email: giftDraft.giverEmail.trim(),
        amount_cents: amount,
        message: giftDraft.message.trim(),
      };
      const { error } = giftDraft.id
        ? await supabase.from("gifts").update(values).eq("id", giftDraft.id)
        : await supabase.from("gifts").insert({ ...values, wedding_id: wedding.id, source: "couple", received_at: new Date().toISOString() });
      if (error) throw error;
      await refresh();
      setGiftDraft(null);
      toast.success("Gift saved");
    } catch {
      toast.error("We couldn't save this gift. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function mark(gift: GiftRow, field: "received_at" | "thanked_at", on: boolean) {
    const now = new Date().toISOString();
    // A thanked gift has necessarily arrived.
    const values = field === "thanked_at" ? { thanked_at: on ? now : null, ...(on && !gift.received_at ? { received_at: now } : {}) } : { received_at: on ? now : null, ...(on ? {} : { thanked_at: null }) };
    const { error } = await supabase.from("gifts").update(values).eq("id", gift.id);
    if (error) toast.error("We couldn't change that. Please try again.");
    await refresh();
  }

  async function removeGift(id: string) {
    const { error } = await supabase.from("gifts").delete().eq("id", id);
    if (error) toast.error("We couldn't delete this gift.");
    await refresh();
  }

  const blankItem = (kind: "gift" | "fund"): ItemDraft => ({ id: null, kind, title: "", description: "", url: "", price: "", quantity: "1", paymentNote: "", photoPath: null });
  const shownGifts = onlyUnthanked ? data.gifts.filter((g) => !g.thanked_at) : data.gifts;

  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <h1 className="truncate text-4xl">Registry</h1>
          <p className="text-sm text-muted-foreground">Add gifts from any shop and funds for things like your honeymoon. Guests mark what they are giving so nothing is bought twice.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setDraft(blankItem("gift"))}>
            <Plus aria-hidden="true" /> Add gift
          </Button>
          <Button variant="outline" onClick={() => setDraft(blankItem("fund"))}>
            <Plus aria-hidden="true" /> Add fund
          </Button>
        </div>
      </div>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat label="Gifts and contributions" value={summary.gifts} />
        <Stat label="Money given" value={formatMoney(summary.pledgedCents, currency)} />
        <Stat label="Thank-you notes to send" value={summary.awaitingThanks} />
      </div>

      <section className="mt-6 grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0 space-y-2">
          <label className="flex items-center gap-3 text-sm font-medium">
            <Switch checked={page?.visible ?? false} disabled={!page} onCheckedChange={(v) => void setVisible(v)} /> Show the registry on our website
          </label>
          <p className="text-sm text-muted-foreground">
            {wedding.published ? "Guests never see who is giving what." : "Guests will see it once your website is published."} Change the page name and introduction under{" "}
            <Link to="/dashboard/website" className="text-primary underline underline-offset-4">
              Website
            </Link>
            .
          </p>
          {page?.visible && wedding.published ? <CopyLinkButton path={`/w/${wedding.slug}/registry`} successMessage="Registry link copied" variant="outline" size="sm">Copy registry link</CopyLinkButton> : null}
        </div>
        <div className="space-y-1">
          <Label htmlFor="registry-currency">Currency</Label>
          <Select value={currency} onValueChange={(v) => void setCurrency(v)} disabled={hasAmounts}>
            <SelectTrigger id="registry-currency" className="w-32" aria-describedby={hasAmounts ? "registry-currency-note" : undefined}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {hasAmounts ? (
            <p id="registry-currency-note" className="max-w-48 text-xs text-muted-foreground">
              Currency is fixed while you have prices, gifts with amounts or a budget.
            </p>
          ) : null}
        </div>
      </section>

      <Tabs defaultValue="items" className="mt-6">
        <TabsList>
          <TabsTrigger value="items">Registry ({data.items.length})</TabsTrigger>
          <TabsTrigger value="gifts">Gifts received ({data.gifts.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="items">
          <ul className="mt-3 space-y-3">
            {data.items.map((item, i) => {
              const progress = registryProgress(item, data.gifts);
              return (
                <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-lg border bg-card p-4 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                  {item.photo_path && urls[item.photo_path] ? <img src={urls[item.photo_path]} alt="" className="size-16 rounded-md object-cover" /> : <div className="size-16 rounded-md bg-secondary" aria-hidden="true" />}
                  <div className="min-w-0">
                    <p className="text-xs tracking-wider uppercase text-muted-foreground">{item.kind === "fund" ? "Fund" : "Gift"}</p>
                    <h2 className="text-2xl [overflow-wrap:anywhere]">{item.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {item.kind === "fund"
                        ? `${formatMoney(progress.raisedCents, currency)} given${item.price_cents ? ` of ${formatMoney(item.price_cents, currency)}` : ""} · ${progress.claimed} ${progress.claimed === 1 ? "contribution" : "contributions"}`
                        : `${item.price_cents !== null ? `${formatMoney(item.price_cents, currency)} · ` : ""}${progress.claimed} of ${item.quantity} chosen`}
                    </p>
                    {item.url ? <p className="mt-1 truncate text-sm text-muted-foreground">{item.url}</p> : null}
                  </div>
                  <div className="col-span-2 flex shrink-0 gap-0.5 sm:col-span-1">
                    <Button variant="ghost" size="icon" disabled={i === 0} aria-label={`Move ${item.title} up`} onClick={() => void move(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon" disabled={i === data.items.length - 1} aria-label={`Move ${item.title} down`} onClick={() => void move(i, 1)}>
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${item.title}`}
                      onClick={() => setDraft({ id: item.id, kind: item.kind === "fund" ? "fund" : "gift", title: item.title, description: item.description, url: item.url, price: money(item.price_cents), quantity: String(item.quantity), paymentNote: item.payment_note, photoPath: item.photo_path })}
                    >
                      <Pencil />
                    </Button>
                    <ConfirmDelete title={`Delete ${item.title}?`} description="Gifts guests already marked stay in your gift list." onConfirm={() => void removeItem(item.id)}>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${item.title}`}>
                        <Trash2 />
                      </Button>
                    </ConfirmDelete>
                  </div>
                </li>
              );
            })}
            {data.items.length === 0 ? <li className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">Nothing here yet. Add a gift from any shop, or a fund guests can contribute to.</li> : null}
          </ul>
        </TabsContent>

        <TabsContent value="gifts">
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={onlyUnthanked} onCheckedChange={(v) => setOnlyUnthanked(v === true)} /> Only gifts still to thank
            </label>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" disabled={data.gifts.length === 0} onClick={() => downloadCsv("gifts.csv", giftsCsv(data.gifts, currency))}>
                <Download aria-hidden="true" /> Download list
              </Button>
              <Button size="sm" onClick={() => setGiftDraft({ id: null, itemId: NO_ITEM, title: "", giverName: "", giverEmail: "", amount: "", message: "" })}>
                <Plus aria-hidden="true" /> Record a gift
              </Button>
            </div>
          </div>
          <ul className="mt-3 space-y-3">
            {shownGifts.map((g) => (
              <li key={g.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border bg-card p-4">
                <div className="min-w-0">
                  <h2 className="text-xl [overflow-wrap:anywhere]">{g.giver_name}</h2>
                  <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">
                    {g.title}
                    {g.quantity > 1 ? ` × ${g.quantity}` : ""}
                    {g.amount_cents !== null ? ` · ${formatMoney(g.amount_cents, currency)}` : ""}
                    {g.source === "guest" ? " · marked by guest" : ""}
                  </p>
                  {g.giver_email ? <p className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{g.giver_email}</p> : null}
                  <ThankYouDraft gift={g} onSave={refresh} />
                  {g.message ? <p className="mt-2 whitespace-pre-line text-sm">“{g.message}”</p> : null}
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                    <label className="flex items-center gap-2">
                      <Checkbox checked={g.received_at !== null} onCheckedChange={(v) => void mark(g, "received_at", v === true)} /> Received
                    </label>
                    <label className="flex items-center gap-2">
                      <Checkbox checked={g.thanked_at !== null} onCheckedChange={(v) => void mark(g, "thanked_at", v === true)} /> Thank-you sent
                    </label>
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Edit gift from ${g.giver_name}`}
                    onClick={() => setGiftDraft({ id: g.id, itemId: g.item_id ?? NO_ITEM, title: g.title, giverName: g.giver_name, giverEmail: g.giver_email, amount: money(g.amount_cents), message: g.message })}
                  >
                    <Pencil />
                  </Button>
                  <ConfirmDelete title={`Delete the gift from ${g.giver_name}?`} description="If it came from your registry, that item becomes available to other guests again." onConfirm={() => void removeGift(g.id)}>
                    <Button variant="ghost" size="icon" aria-label={`Delete gift from ${g.giver_name}`}>
                      <Trash2 />
                    </Button>
                  </ConfirmDelete>
                </div>
              </li>
            ))}
            {shownGifts.length === 0 ? (
              <li className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
                {data.gifts.length === 0 ? "No gifts yet. Gifts guests mark on your registry appear here, and you can record any others yourself." : "Every gift has been thanked."}
              </li>
            ) : null}
          </ul>
        </TabsContent>
      </Tabs>

      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{draft?.kind === "fund" ? (draft.id ? "Edit fund" : "Add fund") : draft?.id ? "Edit gift" : "Add gift"}</DialogTitle>
            <DialogDescription>{draft?.kind === "fund" ? "Guests choose an amount and see how to send it to you." : "Paste a link from any shop so guests know exactly what to buy."}</DialogDescription>
          </DialogHeader>
          {draft ? (
            <form onSubmit={saveItem} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="ri-title">{draft.kind === "fund" ? "Fund name" : "Gift name"}</Label>
                <Input id="ri-title" required maxLength={200} placeholder={draft.kind === "fund" ? "Honeymoon fund" : "Stand mixer"} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ri-desc">Description (optional)</Label>
                <Textarea id="ri-desc" rows={2} maxLength={2000} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="ri-price">{draft.kind === "fund" ? `Goal in ${currency} (optional)` : `Price in ${currency} (optional)`}</Label>
                  <Input id="ri-price" inputMode="decimal" value={draft.price} onChange={(e) => setDraft({ ...draft, price: e.target.value })} />
                </div>
                {draft.kind === "gift" ? (
                  <div className="space-y-1">
                    <Label htmlFor="ri-qty">How many would you like?</Label>
                    <Input id="ri-qty" type="number" min={1} max={999} required value={draft.quantity} onChange={(e) => setDraft({ ...draft, quantity: e.target.value })} />
                  </div>
                ) : null}
              </div>
              <div className="space-y-1">
                <Label htmlFor="ri-url">{draft.kind === "fund" ? "Payment link (optional)" : "Shop link (optional)"}</Label>
                <Input id="ri-url" type="url" maxLength={2000} placeholder={draft.kind === "fund" ? "https://paypal.me/yourname" : "https://"} value={draft.url} onChange={(e) => setDraft({ ...draft, url: e.target.value })} />
              </div>
              {draft.kind === "fund" ? (
                <div className="space-y-1">
                  <Label htmlFor="ri-pay">How to send money (shown to guests after they contribute)</Label>
                  <Textarea id="ri-pay" rows={3} maxLength={1000} placeholder="Bank transfer details, or bring a card on the day." value={draft.paymentNote} onChange={(e) => setDraft({ ...draft, paymentNote: e.target.value })} />
                </div>
              ) : null}
              <div className="space-y-2">
                <Label htmlFor="ri-photo">Photo (optional)</Label>
                <div className="flex items-center gap-3">
                  {draft.photoPath && urls[draft.photoPath] ? <img src={urls[draft.photoPath]} alt="" className="size-16 rounded-md object-cover" /> : null}
                  <Button type="button" variant="outline" size="sm" disabled={uploading} asChild>
                    <label htmlFor="ri-photo" className="cursor-pointer">
                      <ImagePlus aria-hidden="true" /> {uploading ? "Adding…" : draft.photoPath ? "Change photo" : "Add photo"}
                    </label>
                  </Button>
                  <input id="ri-photo" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void addPhoto(e.target.files?.[0]); e.target.value = ""; }} />
                  {draft.photoPath ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setDraft({ ...draft, photoPath: null })}>
                      Remove
                    </Button>
                  ) : null}
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving || uploading}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={giftDraft !== null} onOpenChange={(open) => !open && setGiftDraft(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{giftDraft?.id ? "Edit gift" : "Record a gift"}</DialogTitle>
            <DialogDescription>Keep every gift in one list, including ones that weren't on your registry.</DialogDescription>
          </DialogHeader>
          {giftDraft ? (
            <form onSubmit={saveGift} className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="g-name">Who is it from?</Label>
                <Input id="g-name" required maxLength={200} value={giftDraft.giverName} onChange={(e) => setGiftDraft({ ...giftDraft, giverName: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-email">Their email (optional)</Label>
                <Input id="g-email" type="email" maxLength={320} value={giftDraft.giverEmail} onChange={(e) => setGiftDraft({ ...giftDraft, giverEmail: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-item">Registry item</Label>
                <Select value={giftDraft.itemId} onValueChange={(v) => setGiftDraft({ ...giftDraft, itemId: v })}>
                  <SelectTrigger id="g-item">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_ITEM}>Not on the registry</SelectItem>
                    {data.items.map((i: Item) => (
                      <SelectItem key={i.id} value={i.id}>
                        {i.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {giftDraft.itemId === NO_ITEM || !data.items.some((i) => i.id === giftDraft.itemId) ? (
                <div className="space-y-1">
                  <Label htmlFor="g-title">What did they give?</Label>
                  <Input id="g-title" required maxLength={200} value={giftDraft.title} onChange={(e) => setGiftDraft({ ...giftDraft, title: e.target.value })} />
                </div>
              ) : null}
              <div className="space-y-1">
                <Label htmlFor="g-amount">Amount in {currency} (optional)</Label>
                <Input id="g-amount" inputMode="decimal" value={giftDraft.amount} onChange={(e) => setGiftDraft({ ...giftDraft, amount: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-message">Note (optional)</Label>
                <Textarea id="g-message" rows={2} maxLength={2000} value={giftDraft.message} onChange={(e) => setGiftDraft({ ...giftDraft, message: e.target.value })} />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setGiftDraft(null)}>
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
