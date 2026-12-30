import { createContext, useContext } from "react";
import type { PageContent, PageType } from "@/lib/site-types";

export const LanguageContext = createContext<"en" | "es">("en");
export function useLanguage() {
  const locale = useContext(LanguageContext);
  return { locale, t: locale === "es" ? spanish : english };
}
const spanish = (_original: string, translation: string) => translation;
const english = (original: string, _translation: string) => original;

export const spanishTitles: Record<PageType, string> = {
  home: "Inicio",
  story: "Nuestra historia",
  schedule: "Programa",
  travel: "Viaje",
  party: "Cortejo",
  photos: "Fotos",
  faq: "Preguntas frecuentes",
  rsvp: "Confirmar asistencia",
  registry: "Lista de regalos",
  guestbook: "Libro de visitas",
  songs: "Canciones",
  contact: "Comparte tus datos",
};

/** Only authored text can be translated. URLs, codes, money and photo paths stay canonical. */
export function pagePhrases(c: PageContent) {
  return [
    ...new Set(
      [
        c.welcome,
        c.intro,
        c.body,
        c.note,
        ...c.items.flatMap((i) => [i.q, i.a]),
        ...c.milestones.flatMap((m) => [m.date, m.title, m.body]),
        ...c.hotels.flatMap((h) => [h.deadline, h.note, h.rate]),
        ...c.members.flatMap((m) => [m.role, m.bio]),
        ...c.photos.map((p) => p.caption),
        ...c.registries.map((r) => r.note),
        ...c.activities.flatMap((a) => [a.name, a.note]),
      ].filter(Boolean),
    ),
  ];
}

export function spanishContent(c: PageContent): PageContent {
  const lookup = new Map(c.translations.map((item) => [item.original, item.translation]));
  const translate = (value: string) => lookup.get(value)?.trim() || value;
  return {
    ...c,
    welcome: translate(c.welcome),
    intro: translate(c.intro),
    body: translate(c.body),
    note: translate(c.note),
    items: c.items.map((i) => ({ q: translate(i.q), a: translate(i.a) })),
    milestones: c.milestones.map((m) => ({
      date: translate(m.date),
      title: translate(m.title),
      body: translate(m.body),
    })),
    hotels: c.hotels.map((h) => ({
      ...h,
      deadline: translate(h.deadline),
      note: translate(h.note),
      rate: translate(h.rate),
    })),
    members: c.members.map((m) => ({ ...m, role: translate(m.role), bio: translate(m.bio) })),
    photos: c.photos.map((p) => ({ ...p, caption: translate(p.caption) })),
    registries: c.registries.map((r) => ({ ...r, note: translate(r.note) })),
    activities: c.activities.map((a) => ({
      ...a,
      name: translate(a.name),
      note: translate(a.note),
    })),
  };
}
