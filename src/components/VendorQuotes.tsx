import { useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { vendorQuotesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";
import {
  formatMoney,
  isQuoteReference,
  parseMoney,
  type VendorComparison,
} from "@/lib/wedding-rules";

type Quote = Tables<"vendor_quotes">;
type Props = {
  vendor: Pick<Tables<"plans">, "id" | "wedding_id" | "title">;
  currency: string;
  comparison: VendorComparison<Quote> | undefined;
};

export function VendorQuotes({ vendor, currency, comparison }: Props) {
  const client = useQueryClient();
  const [editor, setEditor] = useState<{ id: string; row?: Quote } | null>(null);
  const [busy, setBusy] = useState(false);
  const [validationError, setValidationError] = useState("");
  const row = editor?.row;
  const queryKey = vendorQuotesQuery(vendor.wedding_id).queryKey;
  const money = (cents: number) => formatMoney(cents, currency);

  async function change(operation: () => PromiseLike<{ error: unknown }>) {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await operation();
      if (error) throw error;
      setEditor(null);
    } catch {
      toast.error(
        "Couldn’t save this quote change. Check the latest vendor details and try again.",
      );
    } finally {
      await client.invalidateQueries({ queryKey });
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "").trim();
    const price = parseMoney(field("price"));
    if (!field("name")) return setValidationError("Enter a quote name.");
    if (price === null)
      return setValidationError("Enter a total up to 1,000,000 with at most two decimal places.");
    const url = field("url");
    if (url && !isQuoteReference(url))
      return setValidationError("Use an HTTPS link without a username or password.");
    setValidationError("");
    const status = field("status");
    const values = {
      name: field("name"),
      price_cents: price,
      inclusions: field("inclusions"),
      expires_on: field("expiry") || null,
      reference_url: url,
      status,
      // A normal edit must preserve any selection made by a partner since opening the editor.
      ...(status === "Declined" && { selected: false }),
    };
    void change(() => {
      const table = supabase.from("vendor_quotes");
      if (row) {
        return table
          .update(values)
          .eq("vendor_id", vendor.id)
          .eq("id", row.id)
          .select("id")
          .single();
      }
      return table.insert({
        ...values,
        id: editor.id,
        wedding_id: vendor.wedding_id,
        vendor_id: vendor.id,
        currency,
      });
    });
  }

  function toggleSelection(quote: Quote) {
    void change(() =>
      quote.selected
        ? supabase
            .from("vendor_quotes")
            .update({ selected: false })
            .eq("vendor_id", vendor.id)
            .eq("id", quote.id)
            .eq("selected", true)
            .select("id")
            .single()
        : supabase.rpc("select_vendor_quote", {
            p_wedding: vendor.wedding_id,
            p_vendor: vendor.id,
            p_quote: quote.id,
          }),
    );
  }

  return (
    <section aria-label={"Quotes for " + vendor.title} className="w-full min-w-0 space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => setEditor({ id: crypto.randomUUID() })}
        >
          <Plus /> Add quote
        </Button>
        {comparison?.selected && (
          <span className="min-w-0 break-words font-medium text-primary">
            Selected · {comparison.selected.name} · {money(comparison.selected.price_cents)}
          </span>
        )}
      </div>
      {comparison && (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {comparison.options.map(({ quote, expired, current }) => (
            <li
              key={quote.id}
              className={
                "flex min-w-0 flex-col gap-2 rounded-lg border p-4 [overflow-wrap:anywhere] " +
                (quote.selected ? "border-primary bg-primary/5" : "bg-background")
              }
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h4 className="font-medium">{quote.name}</h4>
                <span className="rounded-full bg-muted px-2 py-1 text-xs">{quote.status}</span>
              </div>
              <div>
                <p className="text-xl font-medium tabular-nums">{money(quote.price_cents)}</p>
                {current && comparison.lowest !== null && comparison.options.length > 1 && (
                  <p className="text-xs text-muted-foreground">
                    {quote.price_cents === comparison.lowest
                      ? "Lowest current price"
                      : money(quote.price_cents - comparison.lowest) + " above lowest"}
                  </p>
                )}
              </div>
              {quote.inclusions && <p className="whitespace-pre-line">{quote.inclusions}</p>}
              {quote.expires_on && (
                <p className={expired ? "text-destructive" : "text-muted-foreground"}>
                  {expired ? "Expired" : "Valid through"} <time>{quote.expires_on}</time>
                </p>
              )}
              {isQuoteReference(quote.reference_url) && (
                <a
                  className="underline underline-offset-4"
                  href={quote.reference_url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {new URL(quote.reference_url).hostname} <ExternalLink className="inline size-3" />
                </a>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-1 pt-2">
                {(current || quote.selected) && (
                  <Button
                    size="sm"
                    variant={quote.selected ? "default" : "outline"}
                    aria-pressed={quote.selected}
                    disabled={busy}
                    onClick={() => toggleSelection(quote)}
                  >
                    {quote.selected ? (
                      <>
                        <Check /> Clear selection
                      </>
                    ) : comparison.selected ? (
                      "Select instead"
                    ) : (
                      "Select quote"
                    )}
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto"
                  disabled={busy}
                  aria-label={"Edit quote " + quote.name}
                  onClick={() => setEditor({ id: quote.id, row: quote })}
                >
                  <Pencil />
                </Button>
                <ConfirmDelete
                  title={"Delete quote “" + quote.name + "”?"}
                  description={
                    quote.selected
                      ? "This clears your selection for this vendor."
                      : "This cannot be undone."
                  }
                  onConfirm={() =>
                    void change(() =>
                      supabase
                        .from("vendor_quotes")
                        .delete()
                        .eq("vendor_id", vendor.id)
                        .eq("id", quote.id)
                        .select("id")
                        .single(),
                    )
                  }
                >
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={busy}
                    aria-label={"Delete quote " + quote.name}
                  >
                    <Trash2 />
                  </Button>
                </ConfirmDelete>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog
        open={!!editor}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setValidationError("");
            setEditor(null);
          }
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogTitle>{row ? "Edit quote" : "Add quote"}</DialogTitle>
          <DialogDescription className="break-words">{vendor.title}</DialogDescription>
          <form
            onSubmit={save}
            className="grid min-w-0 gap-4 text-sm [&_label]:grid [&_label]:gap-1.5"
          >
            <label>
              Quote name
              <Input
                name="name"
                required
                maxLength={200}
                defaultValue={row?.name}
                placeholder="e.g. Full-day package"
              />
            </label>
            <label>
              Total price ({currency})
              <Input
                name="price"
                inputMode="decimal"
                required
                defaultValue={row ? (row.price_cents / 100).toFixed(2) : ""}
              />
            </label>
            <label>
              Status
              <select
                className="rounded-md border bg-background p-2"
                name="status"
                defaultValue={row?.status}
              >
                {["Received", "Shortlisted", "Declined"].map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
            {row?.selected && <p>Declining this quote clears your selection.</p>}
            <label>
              Inclusions
              <Textarea name="inclusions" maxLength={3000} defaultValue={row?.inclusions} />
            </label>
            <label>
              Valid through
              <Input
                name="expiry"
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                defaultValue={row?.expires_on ?? ""}
              />
            </label>
            <label>
              Reference link (HTTPS)
              <Input
                name="url"
                type="url"
                maxLength={2000}
                defaultValue={row?.reference_url}
                placeholder="https://"
              />
            </label>
            {validationError && (
              <p role="alert" className="text-destructive">
                {validationError}
              </p>
            )}
            <Button disabled={busy}>{busy ? "Saving…" : "Save quote"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
