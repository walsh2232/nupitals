import { createContext, useContext } from "react";
import type { PageContent, PageType } from "@/lib/site-types";

export const LanguageContext = createContext<"en" | "es">("en");
export function useLanguage() {
  const locale = useContext(LanguageContext);
  const t = locale === "es" ? spanish : english;
  const feedback = (message: string) => t(message, spanishFeedback.get(message) ?? message);
  return { locale, t, feedback };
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

export function translatePhrases(c: PageContent) {
  const lookup = new Map(c.translations.map((item) => [item.original, item.translation]));
  return (value: string) => lookup.get(value)?.trim() || value;
}

export function spanishContent(c: PageContent): PageContent {
  const translate = translatePhrases(c);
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

const spanishFeedback = new Map([
  [
    "This page has reached its limit. Thank you for wanting to add to it.",
    "Esta página está llena. Gracias por querer participar.",
  ],
  [
    "The couple isn't accepting these at the moment.",
    "La pareja no acepta aportaciones en este momento.",
  ],
  ["We couldn't save that. Please try again.", "No se pudo guardar. Vuelve a intentarlo."],
  ["This wedding site is not available.", "La página de esta boda no está disponible."],
  ["Use a JPG, PNG or WebP photo under 8 MB.", "Elige una foto JPG, PNG o WebP de menos de 8 MB."],
  [
    "We couldn't save that photo. Please try again.",
    "No se pudo guardar la foto. Vuelve a intentarlo.",
  ],
  [
    "Someone else has just chosen this gift. Refresh the page to see what is still available.",
    "Alguien acaba de elegir este regalo. Actualiza la página para ver los regalos disponibles.",
  ],
  ["Enter the amount you would like to give.", "Indica cuánto quieres aportar."],
  [
    "The RSVP deadline has passed. Please contact the couple directly.",
    "El plazo de confirmación ha terminado. Contacta con la pareja.",
  ],
  ["We couldn't find your invitation.", "No se ha encontrado tu invitación."],
  [
    "Please reply for every guest at each event on your invitation.",
    "Responde por cada invitado en cada evento de tu invitación.",
  ],
  ["That reply doesn't match your invitation.", "La respuesta no coincide con tu invitación."],
  [
    "We couldn't save your reply. Reopen your invitation and try again.",
    "No pudimos guardar tu respuesta. Vuelve a abrir la invitación e inténtalo de nuevo.",
  ],
  [
    "This invitation link isn't valid. Ask the couple for a new personal link.",
    "El enlace de invitación no es válido. Pide otro enlace personal a la pareja.",
  ],
  ["Something went wrong. Please try again.", "Algo ha salido mal. Vuelve a intentarlo."],
  [
    "Couldn’t verify your claim. Reload to try again.",
    "No pudimos comprobar tu reserva. Actualiza la página para intentarlo de nuevo.",
  ],
  [
    "We couldn't save that. Please try again in a moment.",
    "No se pudo guardar. Inténtalo de nuevo en un momento.",
  ],
  [
    "The couple has already recorded this gift, so it can't be changed here.",
    "La pareja ya ha registrado este regalo. Ya no se puede cambiar aquí.",
  ],
  [
    "We couldn't change that. Please try again in a moment.",
    "No se pudo cambiar. Inténtalo de nuevo en un momento.",
  ],
  [
    "That photo is over 8 MB. Choose a smaller one.",
    "La foto supera los 8 MB. Elige una más pequeña.",
  ],
  [
    "We couldn't send that. Please try again in a moment.",
    "No se pudo enviar. Inténtalo de nuevo en un momento.",
  ],
]);
