import { Link, createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, ExternalLink, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { adminWeddingsQuery, type AdminWeddingFilters } from "@/lib/admin-queries";
import { formatWeddingDate } from "@/lib/site-types";

export const Route = createFileRoute("/_authenticated/admin/weddings")({
  loader: ({ context }) => context.queryClient.ensureQueryData(adminWeddingsQuery({ search: "", status: "all", page: 0 })),
  head: () => ({ meta: [
    { title: "Wedding sites — Everly Admin" },
    { name: "description", content: "Search and manage every couple's Everly wedding website." },
    { property: "og:title", content: "Wedding sites — Everly Admin" },
    { property: "og:description", content: "Search and manage every couple's Everly wedding website." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: AdminWeddings,
});

function AdminWeddings() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<AdminWeddingFilters["status"]>("all");
  const [page, setPage] = useState(0);
  const deferredSearch = useDeferredValue(search);
  const filters = { search: deferredSearch, status, page };
  const { data } = useSuspenseQuery(adminWeddingsQuery(filters));
  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));

  return (
    <div className="space-y-6">
      <div><h1 className="text-4xl sm:text-5xl">Wedding sites</h1><p className="mt-2 text-sm text-muted-foreground">Find any couple, review their site and manage its visibility.</p></div>

      <section className="rounded-lg border bg-card">
        <div className="flex flex-col gap-3 border-b p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative w-full md:max-w-sm"><Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" aria-hidden="true" /><Input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search names, address or location" aria-label="Search wedding sites" className="pl-9" /></div>
          <div className="flex gap-1 rounded-full border p-1" role="group" aria-label="Filter by publication">
            {(["all", "published", "draft"] as const).map((value) => <button key={value} type="button" aria-pressed={status === value} onClick={() => { setStatus(value); setPage(0); }} className={`flex-1 rounded-full px-4 py-1.5 text-sm capitalize md:flex-none ${status === value ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{value === "all" ? "All sites" : value === "draft" ? "Drafts" : "Published"}</button>)}
          </div>
        </div>

        <Table>
          <TableHeader><TableRow><TableHead className="pl-4">Couple</TableHead><TableHead>Wedding</TableHead><TableHead>Guests</TableHead><TableHead>Replies</TableHead><TableHead>Status</TableHead><TableHead className="pr-4 text-right">Actions</TableHead></TableRow></TableHeader>
          <TableBody>
            {data.rows.map((wedding) => (
              <TableRow key={wedding.id}>
                <TableCell className="py-3 pl-4"><Link to="/admin/weddings/$weddingId" params={{ weddingId: wedding.id }} className="font-medium hover:underline">{wedding.partnerOne} &amp; {wedding.partnerTwo}</Link><span className="mt-0.5 block text-xs text-muted-foreground">/w/{wedding.slug}</span></TableCell>
                <TableCell><span className="block whitespace-nowrap">{formatWeddingDate(wedding.weddingDate)}</span><span className="mt-0.5 block max-w-40 truncate text-xs text-muted-foreground">{wedding.location || "No location"}</span></TableCell>
                <TableCell>{wedding.guests}<span className="block text-xs text-muted-foreground">{wedding.households} households</span></TableCell>
                <TableCell>{wedding.responses}</TableCell>
                <TableCell><Badge variant={wedding.published ? "default" : "secondary"}>{wedding.published ? "Live" : "Draft"}</Badge><span className="mt-1 block text-xs capitalize text-muted-foreground">{wedding.privacy}</span></TableCell>
                <TableCell className="pr-4 text-right"><div className="flex justify-end gap-1"><Button asChild variant="ghost" size="sm"><Link to="/admin/weddings/$weddingId" params={{ weddingId: wedding.id }}>Manage</Link></Button>{wedding.published ? <Button asChild variant="ghost" size="icon" aria-label={`View ${wedding.partnerOne} and ${wedding.partnerTwo}'s site`}><Link to="/w/$slug" params={{ slug: wedding.slug }} target="_blank"><ExternalLink /></Link></Button> : null}</div></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {data.rows.length === 0 ? <div className="p-10 text-center"><p className="font-medium">No wedding sites match</p><p className="mt-1 text-sm text-muted-foreground">Try another name or change the publication filter.</p></div> : null}
        <div className="flex items-center justify-between gap-3 border-t px-4 py-3"><p className="text-sm text-muted-foreground">{data.total} {data.total === 1 ? "site" : "sites"}</p><div className="flex items-center gap-2"><Button variant="outline" size="icon" aria-label="Previous page" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}><ChevronLeft /></Button><span className="text-sm">Page {page + 1} of {pageCount}</span><Button variant="outline" size="icon" aria-label="Next page" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => value + 1)}><ChevronRight /></Button></div></div>
      </section>
    </div>
  );
}
