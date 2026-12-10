// Wedding-site designs. A design sets colors, fonts and the cover layout; content never depends on it.
export type CoverLayout = "overlay" | "stacked" | "split";

export interface WeddingTheme {
  id: string;
  name: string;
  description: string;
  cover: CoverLayout;
  /** Premium designs are only shown to guests when the wedding has Premium. */
  premium?: true;
  vars: {
    bg: string;
    fg: string;
    muted: string;
    accent: string;
    accentFg: string;
    card: string;
    border: string;
  };
  display: string;
  body: string;
}

const CORMORANT = '"Cormorant Garamond", Georgia, serif';
const PLAYFAIR = '"Playfair Display", Georgia, serif';
const JOST = '"Jost", ui-sans-serif, system-ui, sans-serif';

export const THEMES: WeddingTheme[] = [
  {
    id: "garden",
    name: "Garden",
    description: "Ivory paper with deep sage. Soft and timeless.",
    cover: "overlay",
    vars: {
      bg: "oklch(0.975 0.012 85)",
      fg: "oklch(0.24 0.03 160)",
      muted: "oklch(0.47 0.03 150)",
      accent: "oklch(0.42 0.07 155)",
      accentFg: "oklch(0.98 0.01 85)",
      card: "oklch(0.99 0.008 85)",
      border: "oklch(0.89 0.02 82)",
    },
    display: CORMORANT,
    body: JOST,
  },
  {
    id: "terracotta",
    name: "Terracotta",
    description: "Warm clay and sand for sun-soaked celebrations.",
    cover: "split",
    vars: {
      bg: "oklch(0.96 0.02 70)",
      fg: "oklch(0.28 0.04 40)",
      muted: "oklch(0.5 0.04 45)",
      accent: "oklch(0.58 0.13 42)",
      accentFg: "oklch(0.985 0.01 80)",
      card: "oklch(0.985 0.012 75)",
      border: "oklch(0.88 0.03 65)",
    },
    display: PLAYFAIR,
    body: JOST,
  },
  {
    id: "midnight",
    name: "Midnight",
    description: "Inky navy with candlelight gold. Black tie.",
    cover: "overlay",
    vars: {
      bg: "oklch(0.2 0.035 260)",
      fg: "oklch(0.95 0.015 85)",
      muted: "oklch(0.75 0.03 85)",
      accent: "oklch(0.8 0.1 85)",
      accentFg: "oklch(0.2 0.035 260)",
      card: "oklch(0.25 0.04 260)",
      border: "oklch(0.36 0.04 260)",
    },
    display: PLAYFAIR,
    body: JOST,
  },
  {
    id: "coastal",
    name: "Coastal",
    description: "Sea-glass blue and white linen.",
    cover: "stacked",
    vars: {
      bg: "oklch(0.98 0.008 220)",
      fg: "oklch(0.27 0.04 240)",
      muted: "oklch(0.5 0.035 235)",
      accent: "oklch(0.52 0.08 225)",
      accentFg: "oklch(0.985 0.005 220)",
      card: "oklch(0.995 0.004 220)",
      border: "oklch(0.9 0.015 225)",
    },
    display: CORMORANT,
    body: JOST,
  },
  {
    id: "blush",
    name: "Blush",
    description: "Petal pink with burgundy. Romantic and light.",
    cover: "stacked",
    vars: {
      bg: "oklch(0.97 0.015 20)",
      fg: "oklch(0.3 0.06 15)",
      muted: "oklch(0.52 0.05 15)",
      accent: "oklch(0.45 0.12 15)",
      accentFg: "oklch(0.985 0.008 20)",
      card: "oklch(0.99 0.008 20)",
      border: "oklch(0.9 0.025 20)",
    },
    display: PLAYFAIR,
    body: JOST,
  },
  {
    id: "minimal",
    name: "Minimal",
    description: "Black on white, all typography.",
    cover: "split",
    vars: {
      bg: "oklch(0.99 0 0)",
      fg: "oklch(0.18 0 0)",
      muted: "oklch(0.48 0 0)",
      accent: "oklch(0.18 0 0)",
      accentFg: "oklch(0.99 0 0)",
      card: "oklch(1 0 0)",
      border: "oklch(0.88 0 0)",
    },
    display: JOST,
    body: JOST,
  },
  {
    id: "emerald",
    name: "Emerald",
    description: "Velvet green with antique gold. Lush and formal.",
    cover: "overlay",
    premium: true,
    vars: {
      bg: "oklch(0.24 0.045 165)",
      fg: "oklch(0.95 0.02 90)",
      muted: "oklch(0.78 0.035 110)",
      accent: "oklch(0.8 0.105 88)",
      accentFg: "oklch(0.22 0.04 165)",
      card: "oklch(0.29 0.05 165)",
      border: "oklch(0.4 0.05 160)",
    },
    display: CORMORANT,
    body: JOST,
  },
  {
    id: "noir",
    name: "Noir",
    description: "Soft black with champagne. Modern city glamour.",
    cover: "split",
    premium: true,
    vars: {
      bg: "oklch(0.17 0.005 60)",
      fg: "oklch(0.94 0.012 80)",
      muted: "oklch(0.72 0.015 75)",
      accent: "oklch(0.84 0.06 80)",
      accentFg: "oklch(0.17 0.005 60)",
      card: "oklch(0.22 0.006 60)",
      border: "oklch(0.34 0.008 60)",
    },
    display: PLAYFAIR,
    body: JOST,
  },
  {
    id: "lavender",
    name: "Lavender",
    description: "Pale lilac with deep plum. Dreamy and fresh.",
    cover: "stacked",
    premium: true,
    vars: {
      bg: "oklch(0.97 0.015 305)",
      fg: "oklch(0.29 0.07 315)",
      muted: "oklch(0.5 0.05 310)",
      accent: "oklch(0.43 0.11 315)",
      accentFg: "oklch(0.985 0.008 305)",
      card: "oklch(0.99 0.008 305)",
      border: "oklch(0.9 0.025 305)",
    },
    display: CORMORANT,
    body: JOST,
  },
];

export const ACCENTS: { id: string; name: string; value: string | null; fg: string | null }[] = [
  { id: "default", name: "Design default", value: null, fg: null },
  { id: "sage", name: "Sage", value: "oklch(0.45 0.07 155)", fg: "oklch(0.98 0.01 85)" },
  { id: "clay", name: "Clay", value: "oklch(0.58 0.13 42)", fg: "oklch(0.985 0.01 80)" },
  { id: "burgundy", name: "Burgundy", value: "oklch(0.42 0.12 15)", fg: "oklch(0.985 0.008 20)" },
  { id: "dusty-blue", name: "Dusty blue", value: "oklch(0.52 0.08 235)", fg: "oklch(0.985 0.005 220)" },
  { id: "gold", name: "Gold", value: "oklch(0.7 0.11 80)", fg: "oklch(0.2 0.03 80)" },
];

export const FONT_PAIRS: { id: string; name: string; display: string | null; body: string | null }[] = [
  { id: "default", name: "Design default", display: null, body: null },
  { id: "classic", name: "Classic serif", display: CORMORANT, body: JOST },
  { id: "romantic", name: "Romantic serif", display: PLAYFAIR, body: JOST },
  { id: "modern", name: "Modern sans", display: JOST, body: JOST },
];

export function getTheme(id: string): WeddingTheme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}

/** Inline CSS variables for a wedding site. Unknown ids fall back to the design's own values. */
export function themeStyle(themeId: string, accentId: string, fontPairId: string): Record<string, string> {
  const theme = getTheme(themeId);
  const accent = ACCENTS.find((a) => a.id === accentId);
  const fonts = FONT_PAIRS.find((f) => f.id === fontPairId);
  return {
    "--w-bg": theme.vars.bg,
    "--w-fg": theme.vars.fg,
    "--w-muted": theme.vars.muted,
    "--w-accent": accent?.value ?? theme.vars.accent,
    "--w-accent-fg": accent?.fg ?? theme.vars.accentFg,
    "--w-card": theme.vars.card,
    "--w-border": theme.vars.border,
    "--w-display": fonts?.display ?? theme.display,
    "--w-body": fonts?.body ?? theme.body,
  };
}
