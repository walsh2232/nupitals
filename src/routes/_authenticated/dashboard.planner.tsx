import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Download, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { VendorQuotes } from "@/components/VendorQuotes";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { downloadCsv, downloadFile, planningQuery, vendorQuotesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";
import {
  budgetSummary,
  compareVendorQuotes,
  planBalance,
  plannerCalendar,
  plannerDates,
  formatMoney,
  parseMoney,
  starterTasks,
  localDate,
  toCsv,
} from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/planner")({
  head: () => ({ meta: [{ title: "Planner — Nupitals" }] }),
  validateSearch: (search): { section?: string } => {
    const section = sections.find((s) => s.kind === search["section"]);
    return section ? { section: section.kind } : {};
  },
  component: PlannerPage,
});

const sections = [
  { kind: "task", label: "Checklist", noun: "task" },
  { kind: "expense", label: "Budget", noun: "expense" },
  { kind: "vendor", label: "Vendors", noun: "vendor" },
  { kind: "timeline", label: "Day-of timeline", noun: "activity" },
] as const;
type Plan = Tables<"plans">;
type Editor =
  { mode: "plan"; row?: Plan } | { mode: "budget" } | { mode: "payment"; expense: Plan };
const amount = (value?: number | null) => (value == null ? "" : (value / 100).toFixed(2));
function readMoney(value: string) {
  if (!value) return null;
  const cents = parseMoney(value);
  if (cents === null)
    throw new Error("Enter an amount up to 1,000,000 with at most two decimal places.");
  return cents;
}
function PlannerPage() {
  const { section = "task" } = Route.useSearch();
  return <Planner key={section} kind={section} />;
}

function Planner({ kind }: { kind: string }) {
  const navigate = Route.useNavigate();
  const wedding = useWedding();
  const weddingId = wedding.id;
  const client = useQueryClient();
  const {
    data: { plans, payments },
  } = useSuspenseQuery(planningQuery(weddingId));
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [openOnly, setOpenOnly] = useState(false);
  const [search, setSearch] = useState("");
  const { noun } = sections.find((s) => s.kind === kind)!;
  const row = editor?.mode === "plan" ? editor.row : undefined;
  const task = kind === "task",
    expense = kind === "expense",
    vendor = kind === "vendor",
    timeline = kind === "timeline";
  const group = plans.filter((p) => p.kind === kind);
  const complete = group.filter((p) => p.done).length;
  const today = localDate();
  const quotes = useQuery({ ...vendorQuotesQuery(weddingId), enabled: vendor });
  const comparison = compareVendorQuotes(vendor ? quotes.data ?? [] : [], today);
  const money = (value: number) => formatMoney(value, wedding.currency);
  const totals = budgetSummary(
    plans.filter((p) => p.kind === "expense"),
    payments,
  );
  const paid = (p: Plan) => totals.paidByExpense.get(p.id) ?? 0;
  const balance = (p: Plan) => planBalance(p, totals.paidByExpense);
  const visible = group.filter((p) => {
    if (openOnly && (task ? p.done : expense ? balance(p) <= 0 : false)) return false;
    const options = comparison.vendors.get(p.id)?.options ?? [];
    return [
      p.title, p.owner_name, p.category, p.location, p.notes, p.vendor_status,
      ...options.flatMap(({ quote }) => [quote.name, quote.status, quote.inclusions]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase().trim());
  });
  if (timeline) visible.sort((a, b) => (a.starts_at ?? "").localeCompare(b.starts_at ?? ""));
  const calendarEntries = plannerDates(visible, totals.paidByExpense, wedding.wedding_date);
  function exportCalendar() {
    const calendar = plannerCalendar(calendarEntries);
    downloadFile(kind + ".ics", new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
  }

  async function change(operation: () => PromiseLike<{ error: unknown }>) {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await operation();
      if (error) throw new Error("Couldn’t save that change. Reload and try again.");
      setEditor(null);
      await client.invalidateQueries({ queryKey: planningQuery(weddingId).queryKey });
      await client.invalidateQueries({ queryKey: weddingQuery.queryKey });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn’t save that change.");
    } finally {
      setBusy(false);
    }
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "").trim();
    void change(() => {
      if (editor.mode === "budget")
        return supabase
          .from("weddings")
          .update({ budget_cents: readMoney(field("budget")) })
          .eq("id", weddingId)
          .select("id")
          .single();
      if (editor.mode === "payment") {
        const cents = readMoney(field("paid"));
        if (!cents) throw new Error("Enter a positive payment amount.");
        return supabase
          .from("plan_payments")
          .insert({
            id: field("paymentId"),
            expense_id: editor.expense.id,
            wedding_id: weddingId,
            amount_cents: cents,
            paid_on: field("date"),
            note: field("note"),
          });
      }
      const values = {
        title: field("title"),
        category: field("category"),
        owner_name: field("owner"),
        notes: field("notes"),
        due_date: field("date") || null,
        starts_at: field("time") || null,
        location: field("location"),
        email: field("email"),
        phone: field("phone"),
        vendor_status: field("status") || "Shortlist",
        estimate_cents: readMoney(field("estimate")),
        actual_cents: readMoney(field("actual")),
      };
      if (!values.title) throw new Error("Enter a name.");
      if (expense && values.estimate_cents === null && values.actual_cents === null)
        throw new Error("Add an estimate or agreed cost.");
      return row
        ? supabase.from("plans").update(values).eq("id", row.id).select("id").single()
        : supabase.from("plans").insert({ ...values, wedding_id: weddingId, kind });
    });
  }
  function exportRows() {
    const details = visible.map((p) => [
      p.title,
      p.category,
      p.owner_name,
      p.due_date,
      p.starts_at?.slice(0, 5),
      p.location,
      p.notes,
      task ? (p.done ? "Done" : "Open") : vendor ? p.vendor_status : "",
      p.email,
      p.phone,
      amount(p.estimate_cents),
      amount(p.actual_cents),
      expense ? amount(paid(p)) : "",
      expense ? balance(p) / 100 : "",
    ]);
    downloadCsv(
      kind + ".csv",
      toCsv([
        [
          "Name",
          "Category",
          "Contact / owner",
          "Date",
          "Time",
          "Location",
          "Notes",
          "Status",
          "Email",
          "Phone",
          "Estimate (" + wedding.currency + ")",
          "Agreed",
          "Paid",
          "Balance",
        ],
        ...details,
      ]),
    );
  }
  const target = wedding.budget_cents;
  const stats = [
    ["Budget", target === null ? "Unset" : money(target)],
    ["Projected", money(totals.projected)],
    ["Paid", money(totals.paid)],
    ["Outstanding", money(totals.outstanding)],
  ];
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl">Wedding planner</h1>
        <Button onClick={() => setEditor({ mode: "plan" })}>
          <Plus />
          Add {noun}
        </Button>
      </header>
      <Tabs
        value={kind}
        onValueChange={(value) => {
          void navigate({ search: { section: value }, replace: true, resetScroll: false });
        }}
      >
        <TabsList className="h-auto flex-wrap">
          {sections.map((s) => (
            <TabsTrigger key={s.kind} value={s.kind}>
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {vendor && (
        <section className="space-y-2 rounded-xl border bg-card p-5">
          <h2 className="text-2xl">Compare quotes</h2>
          {quotes.isError ? (
            <div role="alert">
              Couldn’t load vendor quotes.{" "}
              <Button size="sm" variant="outline" onClick={() => void quotes.refetch()}>
                Try again
              </Button>
            </div>
          ) : quotes.isPending ? (
            <p role="status">Loading quotes…</p>
          ) : (
            <p aria-live="polite" className="font-medium tabular-nums">
              {comparison.selectedCount} selected across all vendors · {money(comparison.selectedTotal)}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            Shortlist any number of quotes and select one per vendor. Selections stay after expiry.
            Quotes are for comparison only. Add or update an expense in Budget to track the cost.
          </p>
        </section>
      )}
      {expense && (
        <section className="space-y-4 rounded-xl border bg-card p-5">
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {stats.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="break-words font-display text-2xl">{value}</dd>
              </div>
            ))}
          </dl>
          {target !== null && (
            <>
              <progress
                aria-label="Projected spend"
                className="w-full accent-primary"
                max={Math.max(1, target)}
                value={totals.projected}
              />
              <p>
                {money(Math.abs(target - totals.projected))}{" "}
                {totals.projected > target ? "over budget" : "left to allocate"}
              </p>
            </>
          )}
          <Button variant="outline" onClick={() => setEditor({ mode: "budget" })}>
            Set budget ({wedding.currency})
          </Button>
        </section>
      )}
      {task && (
        <section className="space-y-2 rounded-xl border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl">
              {complete} of {group.length} complete
            </h2>
            {!group.some((p) => p.starter_key) && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void change(() =>
                    supabase.from("plans").upsert(
                      starterTasks(wedding.wedding_date).map((t) => ({
                        ...t,
                        wedding_id: weddingId,
                      })),
                      { onConflict: "wedding_id,starter_key", ignoreDuplicates: true },
                    ),
                  )
                }
              >
                Add starter checklist
              </Button>
            )}
          </div>
          <progress
            aria-label="Checklist progress"
            max={group.length || 1}
            value={complete}
            className="w-full accent-primary"
          />
          {!group.length && (
            <p className="text-sm text-muted-foreground">
              Start with 22 tasks{" "}
              {wedding.wedding_date ? "dated from your wedding day" : "without due dates"}, or add
              your own.
            </p>
          )}
        </section>
      )}
      {timeline && (
        <p className="text-muted-foreground">
          All times are local to the venue. Download the running order to share with your team.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Input
          className="max-w-xs"
          type="search"
          aria-label="Search planner"
          placeholder="Search this list"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {(task || expense) && (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={openOnly} onCheckedChange={(v) => setOpenOnly(v === true)} />
            {task ? "Only open tasks" : "Only unpaid balances"}
          </label>
        )}
        <Button
          className="ml-auto"
          size="sm"
          variant="outline"
          disabled={!calendarEntries.length}
          onClick={exportCalendar}
        >
          <Download />
          Calendar (.ics) · {calendarEntries.length}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!visible.length}
          onClick={exportRows}
        >
          <Download />
          Export CSV
        </Button>
      </div>
      {visible.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {timeline
            ? wedding.wedding_date
              ? "Calendar entries use your wedding date and venue times."
              : "Set a wedding date in Settings to export the timeline to your calendar."
            : "The calendar includes dated " + (task ? "open tasks." : expense ? "unpaid balances." : "follow-ups for vendors you haven’t declined.")}
        </p>
      )}
      {!visible.length && (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {group.length
            ? "No matches. Change your filters."
            : "Add your first " + noun + " to get started."}
        </p>
      )}
      <ul className="divide-y rounded-xl bg-card">
        {visible.map((p) => {
          const overdue =
            p.due_date && p.due_date < today && ((task && !p.done) || (expense && balance(p) > 0));
          return (
            <li key={p.id} className={"flex items-start gap-3 p-4 sm:p-5" + (vendor ? " flex-wrap" : "")}>
              {task && (
                <Checkbox
                  className="mt-1"
                  aria-label={"Complete " + p.title}
                  checked={p.done}
                  disabled={busy}
                  onCheckedChange={(v) =>
                    void change(() =>
                      supabase
                        .from("plans")
                        .update({ done: v === true })
                        .eq("id", p.id),
                    )
                  }
                />
              )}
              {timeline && (
                <time className="font-medium tabular-nums text-primary">
                  {p.starts_at?.slice(0, 5)}
                </time>
              )}
              <div className="min-w-0 flex-1 space-y-1 break-words">
                <h3 className={p.done ? "line-through text-muted-foreground" : "font-medium"}>
                  {p.title}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {[p.category, p.owner_name, p.location, vendor ? p.vendor_status : null]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {p.due_date && (
                  <p className={overdue ? "text-sm text-destructive" : "text-sm"}>
                    {overdue ? "Overdue" : vendor ? "Follow up" : "Due"} {p.due_date}
                  </p>
                )}
                {vendor && (
                  <div className="flex flex-wrap gap-x-3 text-sm underline underline-offset-4">
                    {p.email && <a href={"mailto:" + p.email}>{p.email}</a>}
                    {p.phone && <a href={"tel:" + p.phone}>{p.phone}</a>}
                  </div>
                )}
                {p.notes && (
                  <p className="whitespace-pre-line text-sm text-muted-foreground">{p.notes}</p>
                )}
                {expense && (
                  <div className="space-y-2 pt-2 text-sm">
                    <p>
                      {p.estimate_cents !== null && "Estimate " + money(p.estimate_cents) + " · "}
                      {p.actual_cents !== null &&
                        "Agreed " + money(p.actual_cents) + " · "}Paid {money(paid(p))} ·{" "}
                      <strong>
                        {money(Math.abs(balance(p)))} {balance(p) < 0 ? "credit" : "remaining"}
                      </strong>
                    </p>
                    {payments
                      .filter((payment) => payment.expense_id === p.id)
                      .map((payment) => (
                        <div key={payment.id} className="flex flex-wrap items-center gap-2">
                          <span>
                            {payment.paid_on} · {money(payment.amount_cents)} {payment.note}
                          </span>
                          <ConfirmDelete
                            title="Remove payment?"
                            description="This will update your outstanding balance."
                            onConfirm={() =>
                              void change(() =>
                                supabase.from("plan_payments").delete().eq("id", payment.id),
                              )
                            }
                          >
                            <Button size="sm" variant="ghost">
                              Remove
                            </Button>
                          </ConfirmDelete>
                        </div>
                      ))}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditor({ mode: "payment", expense: p })}
                    >
                      Record payment
                    </Button>
                  </div>
                )}
              </div>
              <div className="flex flex-col sm:flex-row">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={"Edit " + p.title}
                  onClick={() => setEditor({ mode: "plan", row: p })}
                >
                  <Pencil />
                </Button>
                <ConfirmDelete
                  title={"Delete " + p.title + "?"}
                  description={
                    expense
                      ? "Recorded payments for this expense will also be deleted."
                      : vendor
                        ? "All quotes for this vendor will also be deleted."
                        : "This cannot be undone."
                  }
                  onConfirm={() =>
                    void change(() => supabase.from("plans").delete().eq("id", p.id))
                  }
                >
                  <Button variant="ghost" size="icon" aria-label={"Delete " + p.title}>
                    <Trash2 />
                  </Button>
                </ConfirmDelete>
              </div>
              {vendor && quotes.isSuccess && (
                <VendorQuotes
                  vendor={p}
                  currency={wedding.currency}
                  comparison={comparison.vendors.get(p.id)}
                />
              )}
            </li>
          );
        })}
      </ul>
      <Dialog
        open={!!editor}
        onOpenChange={(open) => {
          if (!open && !busy) setEditor(null);
        }}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogTitle>
            {editor?.mode === "payment"
              ? "Record payment"
              : editor?.mode === "budget"
                ? "Set your budget"
                : (row ? "Edit " : "Add ") + noun}
          </DialogTitle>
          <DialogDescription>
            {editor?.mode === "payment"
              ? editor.expense.title
              : expense
                ? "Amounts in " + wedding.currency
                : "Only people managing your wedding can see this."}
          </DialogDescription>
          <form onSubmit={save} className="grid gap-4 text-sm [&_label]:grid [&_label]:gap-1.5">
            {editor?.mode === "budget" && (
              <label>
                Target ({wedding.currency})
                <Input
                  name="budget"
                  inputMode="decimal"
                  defaultValue={amount(target)}
                  placeholder="Leave blank to remove"
                />
              </label>
            )}
            {editor?.mode === "payment" && (
              <>
                <input type="hidden" name="paymentId" defaultValue={crypto.randomUUID()} />
                <label>
                  Amount ({wedding.currency})
                  <Input
                    name="paid"
                    required
                    inputMode="decimal"
                    defaultValue={
                      balance(editor.expense) > 0 ? amount(balance(editor.expense)) : ""
                    }
                  />
                </label>
                <label>
                  Payment date
                  <Input name="date" type="date" required defaultValue={today} max={today} />
                </label>
                <label>
                  Reference
                  <Input name="note" maxLength={300} />
                </label>
              </>
            )}
            {editor?.mode === "plan" && (
              <>
                <label>
                  Name
                  <Input name="title" required maxLength={200} defaultValue={row?.title} />
                </label>
                <label>
                  Category
                  <Input name="category" maxLength={100} defaultValue={row?.category} />
                </label>
                <label>
                  {task ? "Assigned to" : expense ? "Vendor" : "Contact"}
                  <Input
                    name="owner"
                    maxLength={200}
                    defaultValue={row?.owner_name}
                    list={expense ? "suppliers" : undefined}
                  />
                </label>
                <datalist id="suppliers">
                  {plans
                    .filter((p) => p.kind === "vendor")
                    .map((v) => (
                      <option key={v.id} value={v.title} />
                    ))}
                </datalist>
                {timeline ? (
                  <>
                    <label>
                      Venue time
                      <Input
                        name="time"
                        type="time"
                        required
                        defaultValue={row?.starts_at?.slice(0, 5)}
                      />
                    </label>
                    <label>
                      Location
                      <Input name="location" maxLength={300} defaultValue={row?.location} />
                    </label>
                  </>
                ) : (
                  <label>
                    {vendor ? "Follow-up date" : "Due date"}
                    <Input type="date" name="date" defaultValue={row?.due_date ?? ""} />
                  </label>
                )}
                {vendor && (
                  <>
                    <label>
                      Status
                      <select
                        className="rounded-md border bg-background p-2"
                        name="status"
                        defaultValue={row?.vendor_status}
                      >
                        {["Shortlist", "Contacted", "Quoted", "Booked", "Declined"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Email
                      <Input type="email" name="email" maxLength={320} defaultValue={row?.email} />
                    </label>
                    <label>
                      Phone
                      <Input type="tel" name="phone" maxLength={60} defaultValue={row?.phone} />
                    </label>
                  </>
                )}
                {expense && (
                  <div className="grid grid-cols-2 gap-3">
                    <label>
                      Estimate
                      <Input
                        name="estimate"
                        inputMode="decimal"
                        defaultValue={amount(row?.estimate_cents)}
                      />
                    </label>
                    <label>
                      Agreed cost
                      <Input
                        name="actual"
                        inputMode="decimal"
                        defaultValue={amount(row?.actual_cents)}
                      />
                    </label>
                  </div>
                )}
                <label>
                  Notes
                  <Textarea name="notes" maxLength={3000} defaultValue={row?.notes} />
                </label>
              </>
            )}
            <Button disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
