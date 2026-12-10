import type { CSSProperties } from "react";

import { themeStyle, type WeddingTheme } from "@/lib/themes";

/** A small sample of a wedding-site design, used on the designs page and in the editor. */
export function ThemePreview({ theme, image, names = "Emma & Noah" }: { theme: WeddingTheme; image: string; names?: string }) {
  return (
    <div style={themeStyle(theme.id, "default", "default") as CSSProperties} className="overflow-hidden rounded-md border border-w-border bg-w-bg font-w-body text-w-fg">
      <div className="flex justify-center gap-3 border-b border-w-border py-2 text-[9px] tracking-[0.2em] uppercase text-w-muted">
        <span>Home</span>
        <span>Story</span>
        <span>Schedule</span>
        <span>RSVP</span>
      </div>
      <div className="px-5 pt-6 pb-5 text-center">
        <p className="font-w-display text-3xl leading-none">{names}</p>
        <p className="mt-2 text-[10px] tracking-[0.25em] uppercase text-w-muted">June 12, 2027 · Sonoma</p>
        <img src={image} alt="" loading="lazy" width={1536} height={1024} className="mt-4 aspect-[16/10] w-full rounded-sm object-cover" />
        <span className="mt-4 inline-block rounded-full bg-w-accent px-5 py-1.5 text-[10px] tracking-[0.2em] uppercase text-w-accent-fg">RSVP</span>
      </div>
    </div>
  );
}
