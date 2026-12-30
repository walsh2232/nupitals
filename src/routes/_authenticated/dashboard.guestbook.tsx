import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Check, Download, EyeOff, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { InvitationCard } from "@/components/InvitationCard";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { CopyLinkButton } from "@/components/CopyLinkButton";
import { Stat } from "@/components/Stat";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { downloadCsv, guestPostsQuery, pagesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";
import { signPhotoPaths } from "@/lib/photos";
import { guestPostSummary, songsCsv } from "@/lib/wedding-rules";

export const Route = createFileRoute("/_authenticated/dashboard/guestbook")({
  head: () => ({
    meta: [
      { title: "Guest posts — Nupitals" },
      {
        name: "description",
        content:
          "Review guestbook notes, song requests and photos your guests share, and choose what appears on your website.",
      },
      { property: "og:title", content: "Guest posts — Nupitals" },
      {
        property: "og:description",
        content:
          "Review guestbook notes, song requests and photos your guests share, and choose what appears on your website.",
      },
      { property: "og:type", content: "website" },
    ],
  }),
  component: GuestPostsPage,
});

type Post = Tables<"guest_posts">;
const KINDS = [
  { kind: "note", tab: "Guestbook", page: "guestbook", empty: "No guestbook notes yet." },
  { kind: "song", tab: "Song requests", page: "songs", empty: "No song requests yet." },
  { kind: "photo", tab: "Photos", page: "photos", empty: "No guest photos yet." },
] as const;

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

function GuestPostsPage() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data: posts } = useSuspenseQuery(guestPostsQuery(wedding.id));
  const { data: pages } = useSuspenseQuery(pagesQuery(wedding.id));
  const [urls, setUrls] = useState<Record<string, string>>({});
  const summary = guestPostSummary(posts);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: guestPostsQuery(wedding.id).queryKey });

  const photoKey = posts
    .map((p) => p.photo_path ?? "")
    .filter(Boolean)
    .join("|");
  useEffect(() => {
    let live = true;
    signPhotoPaths(photoKey ? photoKey.split("|") : [])
      .then((signed) => live && setUrls(signed))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [photoKey]);

  async function setPageVisible(type: string, visible: boolean) {
    const page = pages.find((p) => p.type === type);
    if (!page) return;
    const { error } = await supabase.from("site_pages").update({ visible }).eq("id", page.id);
    if (error) toast.error("We couldn't change that. Please try again.");
    await queryClient.invalidateQueries({ queryKey: pagesQuery(wedding.id).queryKey });
  }

  async function setOption(values: {
    guest_posts_need_approval?: boolean;
    guest_photos_open?: boolean;
  }) {
    const { error } = await supabase.from("weddings").update(values).eq("id", wedding.id);
    if (error) toast.error("We couldn't change that. Please try again.");
    await queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey });
  }

  async function setStatus(post: Post, status: "approved" | "hidden") {
    const { error } = await supabase.from("guest_posts").update({ status }).eq("id", post.id);
    if (error) toast.error("We couldn't change that. Please try again.");
    await refresh();
  }

  async function approveAll(kind: string) {
    const { error } = await supabase
      .from("guest_posts")
      .update({ status: "approved" })
      .eq("wedding_id", wedding.id)
      .eq("kind", kind)
      .eq("status", "pending");
    if (error) toast.error("We couldn't approve those. Please try again.");
    else toast.success("Approved");
    await refresh();
  }

  async function remove(post: Post) {
    const { error } = await supabase.from("guest_posts").delete().eq("id", post.id);
    if (error) {
      toast.error("We couldn't delete that. Please try again.");
      return;
    }
    if (post.photo_path) await supabase.storage.from("wedding-photos").remove([post.photo_path]);
    await refresh();
  }

  const visible = (type: string) => pages.find((p) => p.type === type)?.visible ?? false;

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="font-display text-3xl">Guest posts</h1>
      <p className="mt-1 text-muted-foreground">
        Guestbook notes, song requests and photos from your guests. You decide what appears on your
        website.
      </p>

      <div className="mt-6 grid gap-3 sm:grid-cols-4">
        <Stat label="Waiting for you" value={summary.pending} />
        <Stat label="Guestbook notes" value={summary.notes} />
        <Stat label="Song requests" value={summary.songs} />
        <Stat label="Guest photos" value={summary.photos} />
      </div>

      <section
        className="mt-6 space-y-3 rounded-lg border bg-card p-4"
        aria-label="What guests can do"
      >
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch
            checked={visible("guestbook")}
            onCheckedChange={(v) => void setPageVisible("guestbook", v)}
          />{" "}
          Guestbook page on our website
        </label>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch
            checked={visible("songs")}
            onCheckedChange={(v) => void setPageVisible("songs", v)}
          />{" "}
          Song requests page on our website
        </label>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch
            checked={wedding.guest_photos_open}
            onCheckedChange={(v) => void setOption({ guest_photos_open: v })}
          />{" "}
          Guests can share photos on our Photos page
        </label>
        <label className="flex items-center gap-3 text-sm font-medium">
          <Switch
            checked={wedding.guest_posts_need_approval}
            onCheckedChange={(v) => void setOption({ guest_posts_need_approval: v })}
          />{" "}
          Hold new posts until we approve them
        </label>
        {wedding.guest_photos_open && !visible("photos") ? (
          <p className="text-sm text-muted-foreground">
            Your Photos page is hidden, so guests can't share photos yet. Show it under Website.
          </p>
        ) : null}
        {wedding.published ? (
          <div className="flex flex-wrap gap-2 pt-1">
            {visible("guestbook") ? (
              <CopyLinkButton
                path={`/w/${wedding.slug}/guestbook`}
                successMessage="Guestbook link copied"
                variant="outline"
                size="sm"
              >
                Copy guestbook link
              </CopyLinkButton>
            ) : null}
            {visible("songs") ? (
              <CopyLinkButton
                path={`/w/${wedding.slug}/songs`}
                successMessage="Song request link copied"
                variant="outline"
                size="sm"
              >
                Copy song request link
              </CopyLinkButton>
            ) : null}
            {wedding.guest_photos_open && visible("photos") ? (
              <CopyLinkButton
                path={`/w/${wedding.slug}/photos`}
                successMessage="Photo sharing link copied"
                variant="outline"
                size="sm"
              >
                Copy photo sharing link
              </CopyLinkButton>
            ) : null}
            {wedding.guest_photos_open && visible("photos") && (
              <InvitationCard
                photoSharing
                household="Share your photos"
                url={new URL("/w/" + wedding.slug + "/photos", window.location.origin).href}
                heading="Our wedding"
                subject="Wedding photos"
                body="Scan to add your favourite moments to our wedding gallery."
              />
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Guests can post once your website is published.
          </p>
        )}
      </section>

      <Tabs defaultValue="note" className="mt-8">
        <TabsList className="h-auto flex-wrap">
          {KINDS.map((k) => {
            const waiting = posts.filter((p) => p.kind === k.kind && p.status === "pending").length;
            return (
              <TabsTrigger key={k.kind} value={k.kind}>
                {k.tab}
                {waiting > 0 ? ` (${waiting} new)` : ""}
              </TabsTrigger>
            );
          })}
        </TabsList>
        {KINDS.map((k) => {
          const list = posts.filter((p) => p.kind === k.kind);
          const waiting = list.filter((p) => p.status === "pending").length;
          return (
            <TabsContent key={k.kind} value={k.kind} className="mt-4">
              <div className="mb-3 flex flex-wrap justify-end gap-2">
                {waiting > 0 ? (
                  <Button variant="outline" size="sm" onClick={() => void approveAll(k.kind)}>
                    <Check aria-hidden="true" /> Approve all {waiting}
                  </Button>
                ) : null}
                {k.kind === "song" && list.length > 0 ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => downloadCsv("song-requests.csv", songsCsv(list))}
                  >
                    <Download aria-hidden="true" /> Download for your DJ
                  </Button>
                ) : null}
              </div>
              {list.length === 0 ? (
                <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
                  {k.empty}
                </p>
              ) : null}
              <ul
                className={
                  k.kind === "photo" ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"
                }
              >
                {list.map((p) => (
                  <li key={p.id} className="rounded-lg border bg-card p-4">
                    {p.photo_path ? (
                      urls[p.photo_path] ? (
                        <img
                          src={urls[p.photo_path]}
                          alt={p.body || `Photo from ${p.name}`}
                          loading="lazy"
                          className="mb-3 aspect-square w-full rounded-md object-cover"
                        />
                      ) : (
                        <div className="mb-3 aspect-square w-full rounded-md bg-muted" />
                      )
                    ) : null}
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="whitespace-pre-line break-words">
                          {p.body}
                          {p.artist ? (
                            <span className="text-muted-foreground"> · {p.artist}</span>
                          ) : null}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {p.name} · {when(p.created_at)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          p.status === "approved"
                            ? "default"
                            : p.status === "pending"
                              ? "secondary"
                              : "outline"
                        }
                      >
                        {p.status === "approved"
                          ? "Approved"
                          : p.status === "pending"
                            ? "Waiting"
                            : "Hidden"}
                      </Badge>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.status !== "approved" ? (
                        <Button size="sm" onClick={() => void setStatus(p, "approved")}>
                          <Check aria-hidden="true" /> Approve
                        </Button>
                      ) : null}
                      {p.status !== "hidden" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void setStatus(p, "hidden")}
                        >
                          <EyeOff aria-hidden="true" /> Hide
                        </Button>
                      ) : null}
                      <ConfirmDelete
                        title="Delete this post?"
                        description={`This permanently removes the post from ${p.name}.`}
                        onConfirm={() => remove(p)}
                      >
                        <Button size="sm" variant="ghost" aria-label={`Delete post from ${p.name}`}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </ConfirmDelete>
                    </div>
                  </li>
                ))}
              </ul>
            </TabsContent>
          );
        })}
      </Tabs>
    </div>
  );
}
