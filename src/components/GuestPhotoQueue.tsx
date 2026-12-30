import { useMutation, useQuery } from "@tanstack/react-query";
import { Check, Download, EyeOff, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { ConfirmDelete } from "@/components/ConfirmDelete";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { downloadFile } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";
import {
  downloadGuestPhotos,
  isGuestPhotoPath,
  PHOTO_BATCH_MIB,
  PHOTO_BATCH_SIZE,
  PhotoSizeError,
} from "@/lib/guest-photo-download";
import { signPhotoPaths } from "@/lib/photos";
import { cn } from "@/lib/utils";

type Photo = Tables<"guest_posts">;
const queues = [
  { status: "pending", label: "Waiting" },
  { status: "approved", label: "Approved" },
  { status: "hidden", label: "Hidden" },
] as const;
type Status = (typeof queues)[number]["status"];
type Change = { ids: string[]; action: "approved" | "hidden" | "delete" };

function Preview({
  photo,
  url,
  loading,
  retry,
}: {
  photo: Photo;
  url: string | undefined;
  loading: boolean;
  retry: () => void;
}) {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <div className="grid aspect-square place-content-center gap-2 bg-muted text-center text-sm text-muted-foreground">
        {loading ? (
          "Loading preview…"
        ) : (
          <>
            Preview unavailable
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setFailed(false);
                retry();
              }}
            >
              Retry preview
            </Button>
          </>
        )}
      </div>
    );
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <button
          className="block w-full cursor-zoom-in"
          aria-label={`Enlarge photo from ${photo.name}`}
        >
          <img
            src={url}
            alt={photo.body || `Photo from ${photo.name}`}
            loading="lazy"
            className="aspect-square w-full object-cover"
            onError={() => setFailed(true)}
          />
        </button>
      </DialogTrigger>
      <DialogContent className="max-h-[95dvh] max-w-4xl overflow-y-auto">
        <DialogTitle className="break-words pr-6">Photo from {photo.name}</DialogTitle>
        <img
          src={url}
          alt={photo.body || `Photo from ${photo.name}`}
          className="max-h-[70dvh] w-full object-contain"
        />
        <DialogDescription className="break-words">{photo.body}</DialogDescription>
      </DialogContent>
    </Dialog>
  );
}

export function GuestPhotoQueue({
  weddingId,
  photos,
  published,
  refresh,
}: {
  weddingId: string;
  photos: Photo[];
  published: boolean;
  refresh: () => Promise<void>;
}) {
  const [status, setStatus] = useState<Status>(
    () =>
      queues.find((queue) => photos.some((photo) => photo.status === queue.status))?.status ??
      "pending",
  );
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selection, setSelection] = useState<string[]>([]);
  const [completed, setCompleted] = useState<number | null>(null);
  const transfer = useRef<AbortController | null>(null);
  useEffect(() => () => transfer.current?.abort(), []);

  const term = search.trim().toLowerCase();
  const matches = photos.filter(
    (p) => !term || (p.name + " " + p.body).toLowerCase().includes(term),
  );
  const filtered = matches.filter((p) => p.status === status);
  const lastPage = Math.max(0, Math.ceil(filtered.length / PHOTO_BATCH_SIZE) - 1);
  const current = Math.min(page, lastPage);
  const visible = filtered.slice(current * PHOTO_BATCH_SIZE, (current + 1) * PHOTO_BATCH_SIZE);
  const selected = visible.filter((p) => selection.includes(p.id)).map((p) => p.id);
  const paths = visible
    .map((p) => p.photo_path)
    .filter((path) => isGuestPhotoPath(weddingId, path));
  const previews = useQuery({
    queryKey: ["guest-photo-previews", weddingId, paths],
    queryFn: () => signPhotoPaths(paths),
    enabled: paths.length > 0,
    gcTime: 0,
    retry: false,
    refetchInterval: 5 * 60 * 60 * 1000,
  });

  function goToPage(next: number) {
    setSelection([]);
    setPage(next);
  }

  const changes = useMutation({
    mutationFn: async ({ ids, action }: Change) => {
      const posts = supabase.from("guest_posts");
      const change = action === "delete" ? posts.delete() : posts.update({ status: action });
      // Only touch photos that are still in the queue the couple reviewed.
      const { data, error } = await change
        .eq("wedding_id", weddingId)
        .eq("kind", "photo")
        .eq("status", status)
        .in("id", ids)
        .select("id,photo_path");
      if (error) throw error;
      if (action === "delete") {
        const path = data[0]?.photo_path;
        if (path && isGuestPhotoPath(weddingId, path)) {
          const result = await supabase.storage.from("wedding-photos").remove([path]);
          if (result.error) toast.error("Post deleted. We couldn't remove its private file.");
        }
      }
      return data.length;
    },
    onSuccess: (count, { ids, action }) => {
      setSelection([]);
      if (count !== ids.length) {
        toast.warning(`Updated ${count} of ${ids.length}. Review the refreshed queue.`);
      } else if (action !== "delete") {
        toast.success(`${count} ${count === 1 ? "photo" : "photos"} ${action}`);
      }
    },
    onError: () => toast.error("We couldn't update those photos. Please try again."),
    onSettled: refresh,
  });
  const busy = changes.isPending || completed !== null;

  async function download() {
    const controller = new AbortController();
    transfer.current = controller;
    setCompleted(0);
    try {
      const result = await downloadGuestPhotos(
        weddingId,
        selected,
        controller.signal,
        setCompleted,
      );
      if (!controller.signal.aborted) downloadFile(result.name, result.file);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof PhotoSizeError) {
        toast.error(
          `Choose fewer photos. Downloads can contain up to ${PHOTO_BATCH_MIB} MiB of photos.`,
        );
      } else {
        toast.error("Download failed. Check that the photos are still approved and try again.");
        await refresh();
      }
    } finally {
      transfer.current = null;
      setCompleted(null);
    }
  }

  function moderationButtons(ids: string[], batch = false) {
    return (
      <>
        {status !== "approved" && (
          <Button
            size="sm"
            disabled={busy}
            onClick={() => changes.mutate({ ids, action: "approved" })}
          >
            <Check aria-hidden="true" /> {batch ? "Approve selected" : "Approve"}
          </Button>
        )}
        {status !== "hidden" && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => changes.mutate({ ids, action: "hidden" })}
          >
            <EyeOff aria-hidden="true" /> {batch ? "Hide selected" : "Hide"}
          </Button>
        )}
      </>
    );
  }

  if (!photos.length) {
    return (
      <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
        No guest photos yet.
      </p>
    );
  }

  return (
    <section aria-label="Guest photos" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter photos">
          {queues.map((queue) => (
            <Button
              key={queue.status}
              size="sm"
              variant={queue.status === status ? "default" : "outline"}
              disabled={busy}
              aria-pressed={queue.status === status}
              onClick={() => {
                setStatus(queue.status);
                goToPage(0);
              }}
            >
              {queue.label} ({matches.filter((p) => p.status === queue.status).length})
            </Button>
          ))}
        </div>
        <Input
          className="sm:max-w-xs"
          type="search"
          placeholder="Search by guest or caption"
          aria-label="Search by guest or caption"
          disabled={busy}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            goToPage(0);
          }}
        />
      </div>
      <p className="text-sm text-muted-foreground">
        {published
          ? "Guests can see approved photos on your Photos page."
          : "Approved photos will appear when your website is published and your Photos page is visible."}
        {status === "approved" &&
          ` Select one to save a WebP or up to ${PHOTO_BATCH_SIZE} for a ZIP (${PHOTO_BATCH_MIB} MiB of photos).`}
      </p>
      {!visible.length ? (
        <p className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
          {term ? "No photos match your search in this queue." : "No photos in this queue."}
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              setSelection(selected.length === visible.length ? [] : visible.map((p) => p.id))
            }
          >
            {selected.length === visible.length ? "Clear selection" : "Select page"}
          </Button>
          <span role="status" className="mr-auto text-sm">
            {completed === null
              ? `${selected.length} selected`
              : `Preparing ${completed} of ${selected.length}…`}
          </span>
          {completed !== null ? (
            <Button size="sm" variant="outline" onClick={() => transfer.current?.abort()}>
              Cancel download
            </Button>
          ) : (
            selected.length > 0 && (
              <>
                {status === "approved" && (
                  <Button size="sm" disabled={busy} onClick={() => void download()}>
                    <Download aria-hidden="true" />{" "}
                    {selected.length === 1 ? "Download photo" : "Download ZIP"}
                  </Button>
                )}
                {moderationButtons(selected, true)}
              </>
            )
          )}
        </div>
      )}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((photo) => {
          const checked = selected.includes(photo.id);
          return (
            <li
              key={photo.id}
              className={cn(
                "flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card",
                checked && "ring-2 ring-primary",
              )}
            >
              <Preview
                key={previews.data?.[photo.photo_path ?? ""]}
                photo={photo}
                url={previews.data?.[photo.photo_path ?? ""]}
                loading={previews.isFetching}
                retry={() => void previews.refetch()}
              />
              <div className="flex grow flex-col gap-3 p-4">
                <label className="flex cursor-pointer items-center gap-3">
                  <Checkbox
                    disabled={busy}
                    checked={checked}
                    aria-label={`Select photo from ${photo.name}`}
                    onCheckedChange={() =>
                      setSelection(
                        checked
                          ? selected.filter((id) => id !== photo.id)
                          : [...selected, photo.id],
                      )
                    }
                  />
                  <span className="min-w-0 break-words text-sm font-medium">
                    {photo.name}
                    <span className="block font-normal text-muted-foreground">
                      {new Date(photo.created_at).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </span>
                </label>
                {photo.body && (
                  <p className="whitespace-pre-line break-words text-sm">{photo.body}</p>
                )}
                <div className="mt-auto flex flex-wrap gap-2">
                  {moderationButtons([photo.id])}
                  <ConfirmDelete
                    title="Delete this photo?"
                    description={`This permanently removes the photo from ${photo.name}.`}
                    onConfirm={() => changes.mutate({ ids: [photo.id], action: "delete" })}
                  >
                    <Button
                      className="ml-auto"
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      aria-label={`Delete photo from ${photo.name}`}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </ConfirmDelete>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {lastPage > 0 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            size="sm"
            variant="outline"
            disabled={busy || current === 0}
            onClick={() => goToPage(current - 1)}
          >
            Previous
          </Button>
          <span className="text-sm">
            Page {current + 1} of {lastPage + 1}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={busy || current === lastPage}
            onClick={() => goToPage(current + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
