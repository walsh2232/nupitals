import { useLanguage } from "./language";
import { contactQuestions, invitationToken, showRsvpQuestion } from "@/lib/wedding-rules";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";

import { usePublicSite } from "@/components/site/site-context";
import { EventLinks } from "@/components/site/WeddingSite";
import { findRsvpParty, sendRsvp } from "@/lib/public-site.functions";
import { formatEventTime, formatWeddingDate, type RsvpParty } from "@/lib/site-types";

const input = "w-full rounded-sm border border-w-border bg-w-card px-3 py-2.5 text-w-fg outline-hidden focus-visible:ring-2 focus-visible:ring-w-accent";
const primary = "inline-flex w-full items-center justify-center rounded-full bg-w-accent px-8 py-3 text-sm tracking-[0.2em] uppercase text-w-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50";
const label = "mb-1.5 block text-sm text-w-muted";

type Choice = { response: "attending" | "declined" | null; meal: string };

function guestName(g: { firstName: string; lastName: string; isPlusOne: boolean }, t: ReturnType<typeof useLanguage>["t"]) {
  const name = `${g.firstName} ${g.lastName}`.trim();
  return name || (g.isPlusOne ? t("Your guest", "Tu acompañante") : t("Guest", "Invitado"));
}

export function RsvpForm({ slug, token: initialToken }: { slug: string; token?: string }) {
  const { locale, t, feedback } = useLanguage();
  const { site } = usePublicSite();
  const [token, setToken] = useState(initialToken);
  const [attempt, setAttempt] = useState(0);
  const find = useServerFn(findRsvpParty);
  const send = useServerFn(sendRsvp);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [party, setParty] = useState<RsvpParty | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [guests, setGuests] = useState<RsvpParty["guests"]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [done, setDone] = useState(false);
  const [unanswered, setUnanswered] = useState<string | null>(null);
  const radioRefs = useRef(new Map<string, HTMLInputElement>());
  const errorId = useId();

  useEffect(() => {
    if (unanswered) radioRefs.current.get(unanswered)?.focus();
  }, [unanswered]);

  function open(p: RsvpParty) {
    const next: Record<string, Choice> = {};
    for (const e of p.events) {
      for (const id of e.guestIds) {
        const prev = p.responses.find((r) => r.eventId === e.id && r.guestId === id);
        next[`${e.id}:${id}`] = { response: prev?.response ?? null, meal: prev?.mealChoice ?? "" };
      }
    }
    setChoices(next);
    setGuests(p.guests);
    setAnswers(Object.fromEntries(p.questions.map((q) => [q.id, q.answer])));
    setNote(p.note);
    setParty(p);
    setUnanswered(null);
    setMessage(null);
  }

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setBusy(true);
    find({ data: { slug, token } })
      .then((res) => {
        if (cancelled) return;
        if (res.status === "ok" && res.parties[0]) open(res.parties[0]);
        else setMessage("This invitation link isn't valid. Ask the couple for a new personal link.");
      })
      .catch(() => !cancelled && setMessage("Something went wrong. Please try again."))
      .finally(() => !cancelled && setBusy(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, slug, attempt]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!party?.open || busy) return;
    const missing = Object.entries(choices).find(([, choice]) => choice.response === null)?.[0];
    if (missing) {
      setMessage(null);
      if (unanswered === missing) radioRefs.current.get(missing)?.focus();
      else setUnanswered(missing);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const res = await send({
        data: {
          slug,
          token: party.token,
          note,
          guests: guests.map((g) => ({ id: g.id, firstName: g.firstName, lastName: g.lastName, dietary: g.dietary })),
          responses: Object.entries(choices).map(([key, c]) => {
            const [eventId = "", guestId = ""] = key.split(":");
            return { eventId, guestId, response: c.response ?? "declined", mealChoice: c.response === "attending" && c.meal ? c.meal : null };
          }),
          answers: Object.entries(answers).map(([questionId, answer]) => ({ questionId, answer })),
        },
      });
      if (res.ok) setDone(true);
      else setMessage(res.error);
    } catch {
      setMessage("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done && party) {
    const anyYes = Object.values(choices).some((c) => c.response === "attending");
    return (
      <div className="rounded-sm border border-w-border bg-w-card p-8 text-center" role="status">
        <h2 className="font-w-display text-3xl">{t("Thank you!","¡Gracias!")}</h2>
        <p className="mt-3 text-w-muted">{anyYes ? t("Your reply is saved. We can't wait to celebrate with you.","Hemos guardado tu respuesta. ¡Qué ganas de celebrarlo contigo!") : t("Your reply is saved. We'll miss you!","Hemos guardado tu respuesta. ¡Te echaremos de menos!")}</p>
        {party.events
          .filter((e) => e.guestIds.some((id) => choices[`${e.id}:${id}`]?.response === "attending"))
          .map((e) => (
            <div key={e.id} className="mt-6 border-t border-w-border pt-5 text-left">
              <h3 className="font-w-display text-2xl">{e.name}</h3>
              <p className="mt-1 text-sm text-w-muted">{formatEventTime(e.startsAt,locale)}</p>
              <EventLinks site={site} event={e} />
            </div>
          ))}
        {party.open ? (
          <button type="button" className="mt-6 text-sm text-w-accent underline underline-offset-4" onClick={() => setDone(false)}>
            {t("Change my reply","Cambiar mi respuesta")}
          </button>
        ) : null}
      </div>
    );
  }

  if (party) {
    return (
      <form onSubmit={onSubmit} className="space-y-8">
        <div className="text-center">
          <p className="text-xs tracking-[0.2em] uppercase text-w-muted">{t("Invitation for","Invitación para")}</p>
          <h2 className="mt-1 font-w-display text-3xl">{party.householdName}</h2>
          {party.deadline ? <p className="mt-2 text-sm text-w-muted">{t("Please reply by","Responde antes del")} {formatWeddingDate(party.deadline,locale)}</p> : null}
        </div>
        {!party.open ? (
          <p className="rounded-sm border border-w-border bg-w-card p-4 text-center text-sm" role="alert">
            {t("The RSVP deadline has passed. Please contact the couple directly to change your reply.","El plazo de confirmación ha terminado. Contacta con la pareja para modificar tu respuesta.")}
          </p>
        ) : null}
        {party.events.map((ev) => (
          <fieldset key={ev.id} className="rounded-sm border border-w-border bg-w-card p-5" disabled={!party.open}>
            <legend className="px-2 font-w-display text-2xl">{ev.name}</legend>
            <p className="text-sm text-w-muted">
              {formatEventTime(ev.startsAt,locale)}
              {ev.venue ? ` · ${ev.venue}` : ""}
            </p>
            {ev.address && <p className="text-sm text-w-muted">{ev.address}</p>}
            {ev.description && <p className="mt-2 whitespace-pre-line">{ev.description}</p>}
            <EventLinks site={site} event={ev} />
            <div className="mt-4 space-y-4">
              {ev.guestIds.map((id) => {
                const g = guests.find((x) => x.id === id);
                if (!g) return null;
                const key = `${ev.id}:${id}`;
                const choice = choices[key] ?? { response: null, meal: "" };
                const set = (patch: Partial<Choice>) => setChoices((prev) => ({ ...prev, [key]: { ...choice, ...patch } }));
                const showError = unanswered === key;
                return (
                  <div key={id} className="border-t border-w-border pt-4 first:border-t-0 first:pt-0">
                    <p className="font-medium">{guestName(g, t)}</p>
                    <div
                      role="radiogroup"
                      aria-label={`${guestName(g, t)}, ${ev.name}`}
                      aria-required="true"
                      aria-invalid={showError || undefined}
                      aria-describedby={showError ? errorId : undefined}
                      className="mt-2 flex gap-2"
                    >
                      {(["attending", "declined"] as const).map((value) => (
                        <label key={value} className={`relative flex-1 cursor-pointer rounded-full border px-4 py-2 text-center text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-w-accent ${choice.response === value ? "border-w-accent bg-w-accent text-w-accent-fg" : "border-w-border"}`}>
                          <input
                            ref={value === "attending" ? (node) => {
                              if (node) radioRefs.current.set(key, node);
                              else radioRefs.current.delete(key);
                            } : undefined}
                            type="radio"
                            className="sr-only"
                            name={key}
                            checked={choice.response === value}
                            onChange={() => {
                              set({ response: value });
                              if (showError) setUnanswered(null);
                            }}
                          />
                          {value === "attending" ? t("Accept","Aceptar") : t("Decline","Rechazar")}
                        </label>
                      ))}
                    </div>
                    {showError ? (
                      <p id={errorId} role="alert" className="mt-2 text-sm text-w-fg">
                        {t("Choose Accept or Decline for","Elige Aceptar o Rechazar para")} {guestName(g, t)} {t("at","en")} {ev.name}.
                      </p>
                    ) : null}
                    {choice.response === "attending" && ev.mealOptions.length > 0 ? (
                      <div className="mt-3">
                        <label className={label} htmlFor={`meal-${key}`}>
                          {t("Meal choice","Menú")}
                        </label>
                        <select id={`meal-${key}`} className={input} value={choice.meal} onChange={(e) => set({ meal: e.target.value })}>
                          <option value="">{t("Choose a meal","Elige un menú")}</option>
                          {ev.mealOptions.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </fieldset>
        ))}

        <fieldset className="space-y-4" disabled={!party.open}>
          {guests.map((g, i) => {
            const patch = (p: Partial<typeof g>) => setGuests((prev) => prev.map((x, j) => (j === i ? { ...x, ...p } : x)));
            return (
              <div key={g.id} className="rounded-sm border border-w-border bg-w-card p-5">
                <p className="font-medium">{guestName(g, t)}</p>
                {g.isPlusOne ? (
                  <div className="mt-3 grid gap-3 @xl:grid-cols-2">
                    <div>
                      <label className={label} htmlFor={`fn-${g.id}`}>
                        {t("Guest's first name","Nombre del acompañante")}
                      </label>
                      <input id={`fn-${g.id}`} className={input} value={g.firstName} onChange={(e) => patch({ firstName: e.target.value })} />
                    </div>
                    <div>
                      <label className={label} htmlFor={`ln-${g.id}`}>
                        {t("Guest's last name","Apellido del acompañante")}
                      </label>
                      <input id={`ln-${g.id}`} className={input} value={g.lastName} onChange={(e) => patch({ lastName: e.target.value })} />
                    </div>
                  </div>
                ) : null}
                <div className="mt-3">
                  <label className={label} htmlFor={`diet-${g.id}`}>
                    {t("Dietary needs (optional)","Necesidades alimentarias (opcional)")}
                  </label>
                  <input id={`diet-${g.id}`} className={input} value={g.dietary} onChange={(e) => patch({ dietary: e.target.value })} />
                </div>
              </div>
            );
          })}
          {party.questions.filter((q) => showRsvpQuestion(q.audience, Object.values(choices))).map((q) => {
            const field = contactQuestions.find((f) => f.prompt === q.prompt);
            const props = {
              id: "q-" + q.id, className: input, value: answers[q.id] ?? "",
              autoComplete: field?.autoComplete, maxLength: 2000,
              onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
                setAnswers((prev) => ({ ...prev, [q.id]: e.target.value })),
            };
            return (
            <div key={q.id}>
              <label className={label} htmlFor={`q-${q.id}`}>
                {field ? t(q.prompt, {
                  email: "Correo electrónico para novedades de la boda (opcional)",
                  tel: "Teléfono para novedades de la boda (opcional)",
                  address: "Dirección postal completa con código postal y país (opcional)",
                }[field.type]) : q.prompt}
              </label>
              {field?.type === "address" ? <textarea {...props} rows={3} /> : <input {...props} type={field?.type ?? "text"} />}
              {field && <p className="text-xs text-w-muted">{t("Shared with the couple and anyone with your household link.","La pareja y quienes tengan el enlace de tu familia podrán ver esta información.")}</p>}
            </div>
          );})}
          <div>
            <label className={label} htmlFor="rsvp-note">
              {t("A note for the couple (optional)","Nota para la pareja (opcional)")}
            </label>
            <textarea id="rsvp-note" rows={3} className={input} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </fieldset>
        {message ? (
          <p className="text-center text-sm text-w-accent" role="alert">
            {feedback(message)}
          </p>
        ) : null}
        {party.open ? (
          <button type="submit" className={primary} disabled={busy}>
            {busy ? t("Saving…","Guardando…") : t("Send reply","Enviar respuesta")}
          </button>
        ) : null}
      </form>
    );
  }

  return (
    <div className="space-y-4 text-center" role="status">
      <h2 className="font-w-display text-3xl">{t("Your invitation","Tu invitación")}</h2>
      <p className="text-w-muted">
        {message ? feedback(message) : (token ? t("Opening your invitation…","Abriendo tu invitación…") : t("Open the personal RSVP link the couple shared with you. If you need another copy, please ask them to resend it.","Abre el enlace personal que te envió la pareja. Si lo necesitas, pídeles otra copia."))}
      </p>
      {(!token || message) && (
        <form className="space-y-3" onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get("link");
          const next = invitationToken(String(value), slug, window.location.origin);
          if (!next) return setMessage(t("Paste the complete personal RSVP link for this wedding.","Pega el enlace completo de invitación a esta boda."));
          setMessage(null);
          setToken(next);
          setAttempt((n) => n + 1);
        }}>
          <label className={label} htmlFor="personal-link">{t("Paste your personal RSVP link","Pega tu enlace personal de invitación")}</label>
          <input className={input} id="personal-link" name="link" type="url" autoComplete="off" required />
          <button className={primary} disabled={busy}>{t("Open invitation","Abrir invitación")}</button>
        </form>
      )}
    </div>
  );
}
