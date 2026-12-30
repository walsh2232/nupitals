import { useSuspenseQuery } from "@tanstack/react-query";
import { useWedding } from "@/hooks/use-wedding";
import { pagesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { todayIso } from "@/lib/wedding-rules";

export function SiteInsights() {
  const { id } = useWedding();
  const since = todayIso(new Date(Date.now() - 29 * 86400000));
  const { data: pages } = useSuspenseQuery(pagesQuery(id));
  const { data: rows } = useSuspenseQuery({
    queryKey: ["views", id, since],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_views")
        .select("page,views,day")
        .eq("wedding_id", id)
        .gte("day", since);
      if (error) throw error;
      return data;
    },
  });
  const views = pages
    .map((p) => ({
      title: p.title,
      count: rows.filter((r) => r.page === p.type).reduce((n, r) => n + r.views, 0),
    }))
    .filter((p) => p.count)
    .sort((a, b) => b.count - a.count);
  const total = views.reduce((n, p) => n + p.count, 0);
  return (
    <section className="rounded-lg border bg-card p-5">
      <h2 className="text-3xl">Website activity</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {total.toLocaleString()} page views in the last 30 days · Includes repeat visits
      </p>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-x-10">
        {views.map((p, i) => (
          <li key={i} className="min-w-0">
            <div className="flex justify-between gap-3 text-sm">
              <span className="truncate">{p.title}</span>
              <span className="tabular-nums">{p.count.toLocaleString()}</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-secondary">
              <div className="h-full bg-primary" style={{ width: (p.count / total) * 100 + "%" }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
