import { useLanguage } from "./language";
import { useServerFn } from "@tanstack/react-start";
import { Music } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";

import { usePublicSite } from "@/components/site/site-context";
import { postToSite, sharePhoto } from "@/lib/public-site.functions";
import type { GuestPost } from "@/lib/site-types";

const input =
  "w-full rounded-sm border border-w-border bg-w-bg px-3 py-2.5 text-w-fg outline-hidden focus-visible:ring-2 focus-visible:ring-w-accent";
const primary =
  "inline-flex items-center justify-center rounded-full bg-w-accent px-6 py-2.5 text-xs tracking-[0.2em] uppercase text-w-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50";
const label = "mb-1 block text-sm text-w-muted";

export type GuestPostKind = "note" | "song" | "photo";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });

export function GuestbookList({ notes }: { notes: GuestPost[] }) {
  const { t } = useLanguage();
  if (notes.length === 0)
    return (
      <p className="text-center text-w-muted">
        {t("Be the first to leave a note.", "Sé la primera persona en dejar una nota.")}
      </p>
    );
  return (
    <ul className="space-y-4">
      {notes.map((n) => (
        <li key={n.id} className="rounded-sm border border-w-border bg-w-card p-5">
          <p className="whitespace-pre-line break-words">{n.body}</p>
          <p className="mt-3 text-sm text-w-muted">
            {n.name} · {day(n.createdAt)}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function SongList({ songs }: { songs: GuestPost[] }) {
  const { t } = useLanguage();
  if (songs.length === 0)
    return (
      <p className="text-center text-w-muted">
        {t("No requests yet. What gets you dancing?", "Aún no hay canciones. ¿Qué te hace bailar?")}
      </p>
    );
  return (
    <ul className="divide-y divide-w-border">
      {songs.map((s) => (
        <li key={s.id} className="flex items-start gap-3 py-3">
          <Music aria-hidden="true" className="mt-1 size-4 shrink-0 text-w-accent" />
          <div>
            <p>
              <span className="font-medium">{s.body}</span>
              {s.artist ? <span className="text-w-muted"> · {s.artist}</span> : null}
            </p>
            <p className="text-sm text-w-muted">
              {t("Requested by", "Solicitada por")} {s.name}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export function GuestPhotoGrid({ photos }: { photos: GuestPost[] }) {
  if (photos.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3">
      {photos.map((p) => (
        <figure key={p.id}>
          <img
            src={p.photoUrl ?? ""}
            alt={p.body || `Photo shared by ${p.name}`}
            loading="lazy"
            className="aspect-square w-full rounded-sm object-cover"
          />
          <figcaption className="mt-1.5 text-center text-xs text-w-muted">
            {p.body ? `${p.body} · ${p.name}` : p.name}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

const copy = {
  note: {
    button: "Sign the guestbook",
    body: "Your message",
    pending: "Thank you. Your note will appear once the couple has seen it.",
    approved: "Thank you. Your note has been added.",
  },
  song: {
    button: "Request a song",
    body: "Song",
    pending: "Thank you. Your request has been sent to the couple.",
    approved: "Thank you. Your song is on the list.",
  },
  photo: {
    button: "Share a photo",
    body: "Caption (optional)",
    pending: "Thank you. Your photo will appear once the couple has seen it.",
    approved: "Thank you. Your photo has been added.",
  },
} as const;

/** The form guests use to add a guestbook note, a song request or a photo. */
export function GuestPostForm({ slug, kind }: { slug: string; kind: GuestPostKind }) {
  const { t, feedback } = useLanguage();
  const { password, refresh } = usePublicSite();
  const post = useServerFn(postToSite);
  const share = useServerFn(sharePhoto);
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [artist, setArtist] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const labels = copy[kind];
  const text = {
    button: t(
      labels.button,
      { note: "Firmar el libro", song: "Pedir una canción", photo: "Compartir una foto" }[kind],
    ),
    body: t(
      labels.body,
      { note: "Tu mensaje", song: "Canción", photo: "Pie de foto (opcional)" }[kind],
    ),
    pending: t(labels.pending, "Gracias. La pareja revisará tu aportación."),
    approved: t(labels.approved, "Gracias. Tu aportación ya está publicada."),
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(null);
    const photo = file.current?.files?.[0];
    if (kind === "photo" && !photo) {
      setError(t("Choose a photo to share.", "Elige una foto para compartir."));
      return;
    }
    if (photo && photo.size > 8 * 1024 * 1024) {
      setError("That photo is over 8 MB. Choose a smaller one.");
      return;
    }
    setBusy(true);
    try {
      let res;
      if (kind === "photo" && photo) {
        const form = new FormData();
        form.set("slug", slug);
        form.set("name", name);
        form.set("caption", body);
        form.set("photo", photo);
        if (password) form.set("password", password);
        res = await share({ data: form });
      } else {
        res = await post({
          data: {
            slug,
            kind: kind === "song" ? "song" : "note",
            name,
            body,
            artist,
            ...(password ? { password } : {}),
          },
        });
      }
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setDone(text[res.status]);
      setBody("");
      setArtist("");
      if (file.current) file.current.value = "";
      if (res.status === "approved")
        await refresh?.().catch(() => setDone(text.approved + t(" Reload the page to see it.", " Actualiza la página para verla.")));
    } catch {
      setError("We couldn't send that. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-sm border border-w-border bg-w-card p-5 text-left"
    >
      <div>
        <label htmlFor={`${id}-name`} className={label}>
          {t("Your name", "Tu nombre")}
        </label>
        <input
          id={`${id}-name`}
          className={input}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={120}
          required
          autoComplete="name"
        />
      </div>
      {kind === "photo" ? (
        <div>
          <label htmlFor={`${id}-file`} className={label}>
            {t("Photo (JPG, PNG or WebP, up to 8 MB)", "Foto (JPG, PNG o WebP, hasta 8 MB)")}
          </label>
          <input
            id={`${id}-file`}
            ref={file}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="block w-full text-sm text-w-muted file:mr-3 file:rounded-full file:border file:border-w-border file:bg-w-bg file:px-4 file:py-2 file:text-w-fg"
          />
        </div>
      ) : null}
      <div>
        <label htmlFor={`${id}-body`} className={label}>
          {text.body}
        </label>
        {kind === "note" ? (
          <textarea
            id={`${id}-body`}
            className={input}
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            required
          />
        ) : (
          <input
            id={`${id}-body`}
            className={input}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={kind === "photo" ? 300 : 200}
            required={kind === "song"}
          />
        )}
      </div>
      {kind === "song" ? (
        <div>
          <label htmlFor={`${id}-artist`} className={label}>
            {t("Artist (optional)", "Artista (opcional)")}
          </label>
          <input
            id={`${id}-artist`}
            className={input}
            value={artist}
            onChange={(e) => setArtist(e.target.value)}
            maxLength={200}
          />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-w-fg">
          {feedback(error)}
        </p>
      ) : null}
      {done ? (
        <p role="status" className="text-sm text-w-accent">
          {done}
        </p>
      ) : null}
      <button type="submit" className={primary} disabled={busy}>
        {busy ? t("Sending…", "Enviando…") : text.button}
      </button>
    </form>
  );
}
