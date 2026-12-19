import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Mail, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminMessagesQuery, type AdminMessageFilters } from "@/lib/admin-queries";

const KIND_LABELS: Record<string, string> = { save_the_date: "Save the date", invitation: "Invitation", update: "Update" };
const selectClass = "h-9 rounded-md border border-input bg-background px-3 text-sm";

export const Route = createFileRoute("/_authenticated/admin/messages")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminMessagesQuery({ search: "", kind: "all", page: 0 })),
  head: () => ({ meta: [
    { title: "Message activity — Nupitals Admin" },
    { name: "description", content: "Review save-the-dates, invitations and updates prepared across Nupitals." },
    { property: "og:title", content: "Message activity — Nupitals Admin" },
    { property: "og:description", content: "Review save-the-dates, invitations and updates prepared across Nupitals." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AdminMessages,
});

function AdminMessages() {
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<AdminMessageFilters["kind"]>("all");
  const [page, setPage] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const { data } = useSuspenseQuery(adminMessagesQuery({ search: deferredSearch, kind, page }));
  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-6">
      <div><h1 className="text-4xl sm:text-5xl">Message activity</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">Review the save-the-dates, invitations and updates couples have prepared. Guest email addresses and private replies are not shown here.</p></div>
      <section className="rounded-lg border bg-card">
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-end">
          <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search message subjects" aria-label="Search message subjects" className="pl-9" /></div>
          <div className="space-y-1"><Label htmlFor="message-kind" className="text-xs">Message type</Label><select id="message-kind" className={selectClass} value={kind} onChange={(event) => { setKind(event.target.value as AdminMessageFilters["kind"]); setPage(0); }}><option value="all">All messages</option><option value="save_the_date">Save the dates</option><option value="invitation">Invitations</option><option value="update">Updates</option></select></div>
        </div>
        {data.rows.length === 0 ? <div className="p-12 text-center"><Mail className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 font-medium">No messages found</p><p className="mt-1 text-sm text-muted-foreground">Prepared messages will appear here.</p></div> : (
          <ul className="divide-y">
            {data.rows.map((message) => (
              <li key={message.id} className="p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{KIND_LABELS[message.kind] ?? message.kind}</Badge><span className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(message.createdAt))} UTC</span></div><h2 className="mt-2 text-xl">{message.subject}</h2></div><span className="text-sm text-muted-foreground">{message.recipients} {message.recipients === 1 ? "household" : "households"}</span></div>
                <p className="mt-2 line-clamp-2 max-w-4xl whitespace-pre-line text-sm text-muted-foreground">{message.body}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm"><span>{message.wedding.partnerOne} &amp; {message.wedding.partnerTwo} · <span className="capitalize">{message.audience.replace("tag:", "Label: ")}</span></span><Link to="/admin/weddings/$weddingId" params={{ weddingId: message.weddingId }} className="font-medium text-primary underline underline-offset-4">View wedding</Link></div>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3"><p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "message" : "messages"}</p><div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft /></Button><span className="text-sm">Page {page + 1} of {pageCount}</span><Button variant="outline" size="icon" aria-label="Next page" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => value + 1)}><ChevronRight /></Button></div></div>
      </section>
    </div>
  );
}
