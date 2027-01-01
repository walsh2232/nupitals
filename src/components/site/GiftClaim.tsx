import { useLanguage } from "./language";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";

import { usePublicSite } from "@/components/site/site-context";
import { checkGift, claimGift, undoGift } from "@/lib/public-site.functions";
import type { RegistryEntry } from "@/lib/site-types";
import { formatMoney, parseMoney } from "@/lib/wedding-rules";

const input = "w-full rounded-sm border border-w-border bg-w-bg px-3 py-2.5 text-w-fg outline-hidden focus-visible:ring-2 focus-visible:ring-w-accent";
const primary = "inline-flex w-full items-center justify-center rounded-full bg-w-accent px-6 py-2.5 text-xs tracking-[0.2em] uppercase text-w-accent-fg transition-opacity hover:opacity-90 disabled:opacity-50";
const quiet = "text-sm text-w-muted underline underline-offset-4";
const label = "mb-1 block text-sm text-w-muted";

interface Mine {
  token: string;
  quantity: number;
  amountCents: number | null;
  paymentNote: string;
}

const storageKey = (slug: string, itemId: string) => `gift:${slug}:${itemId}`;

function readMine(slug: string, itemId: string): Mine | null {
  try {
    const raw = window.localStorage.getItem(storageKey(slug, itemId));
    const value = raw ? (JSON.parse(raw) as Partial<Mine>) : null;
    return value && typeof value.token === "string" ? { token: value.token, quantity: Number(value.quantity) || 1, amountCents: typeof value.amountCents === "number" ? value.amountCents : null, paymentNote: "" } : null;
  } catch {
    return null;
  }
}

/** Lets a guest say they are giving one registry entry, and undo it from the same browser. */
export function GiftClaim({ slug, item, currency }: { slug: string; item: RegistryEntry; currency: string }) {
  const { locale, t, feedback } = useLanguage();
  const { password, refresh } = usePublicSite();
  const claim = useServerFn(claimGift);
  const undo = useServerFn(undoGift);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mine, setMine] = useState<Mine | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");

  const check = useServerFn(checkGift);

  useEffect(() => {
    const saved = readMine(slug, item.id);
    setMine(saved);
    if (!saved) return;
    let live = true;
    // The couple may have removed this claim or changed how to pay since this browser saved it.
    check({ data: { slug, token: saved.token, itemId: item.id, password } })
      .then((now) => {
        if (!live) return;
        if (!now.exists) {
          window.localStorage.removeItem(storageKey(slug, item.id));
          setMine(null);
        } else if (now.paymentNote !== saved.paymentNote) {
          const next = { ...saved, paymentNote: now.paymentNote };
          setMine(next);
        }
      })
      .catch(() => { if (live) setError("Couldn’t verify your claim. Reload to try again."); });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the server function handle is not stable between renders
  }, [slug, item.id, password]);

  const left = item.quantity - item.claimed;
  const fund = item.kind === "fund";

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const amountCents = fund ? parseMoney(amount, locale) : null;
    if (fund && (!amountCents || amountCents < 1)) {
      setError(t("Enter the amount you would like to give, for example 50.","Indica cuánto quieres aportar, por ejemplo 50."));
      return;
    }
    setBusy(true);
    try {
      const res = await claim({ data: { slug, ...(password ? { password } : {}), itemId: item.id, name, email: email.trim(), quantity: fund ? 1 : quantity, amountCents, message } });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const saved: Mine = { token: res.token, quantity: fund ? 1 : quantity, amountCents, paymentNote: res.paymentNote };
      try {
        window.localStorage.setItem(storageKey(slug, item.id), JSON.stringify({ ...saved, paymentNote: "" }));
      } catch {
        // Private browsing: the gift is saved, only the undo link is unavailable later.
      }
      setMine(saved);
      setOpen(false);
      await refresh?.();
    } catch {
      setError("We couldn't save that. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  async function onUndo() {
    if (!mine) return;
    setBusy(true);
    setError(null);
    try {
      const res = await undo({ data: { slug, token: mine.token } });
      const gone = !res.ok && !(await check({ data: { slug, token: mine.token, itemId: item.id, password } })).exists;
      if (!res.ok && !gone) setError("The couple has already recorded this gift, so it can't be changed here.");
      else {
        window.localStorage.removeItem(storageKey(slug, item.id));
        setMine(null);
        await refresh?.();
      }
    } catch {
      setError("We couldn't change that. Please try again in a moment.");
    } finally {
      setBusy(false);
    }
  }

  if (mine) {
    return (
      <div className="rounded-sm border border-w-border p-4 text-sm" role="status">
        <p className="font-medium">{fund ? `${t("Thank you for giving","Gracias por aportar")} ${mine.amountCents ? formatMoney(mine.amountCents, currency) : ""}`.trim() : mine.quantity > 1 ? t(`Thank you. ${mine.quantity} are marked as yours to give.`, `Gracias. Has reservado ${mine.quantity} regalos.`) : t("Thank you. This gift is marked as yours to give.","Gracias. Has reservado este regalo.")}</p>
        {fund && mine.paymentNote ? <p className="mt-2 whitespace-pre-line text-w-muted">{mine.paymentNote}</p> : null}
        {item.url ? (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-w-accent underline underline-offset-4">
            <ExternalLink aria-hidden="true" className="size-3.5" /> {fund ? t("Send your gift","Enviar tu regalo") : t("Buy this gift","Comprar el regalo")}
          </a>
        ) : null}
        <div className="mt-3">
          <button type="button" className={quiet} disabled={busy} onClick={() => void onUndo()}>
            {busy ? t("Removing…","Eliminando…") : t("I changed my mind","He cambiado de opinión")}
          </button>
        </div>
        {error ? <p className="mt-2 text-w-accent" role="alert">{feedback(error)}</p> : null}
      </div>
    );
  }

  if (!fund && left <= 0) return <p className="text-sm text-w-muted">{t("Someone is already giving this.","Alguien ya eligió este regalo.")}</p>;

  if (!open) {
    return (
      <button type="button" className={primary} onClick={() => setOpen(true)}>
        {fund ? t("Contribute","Contribuir") : t("I'll give this","Regalar")}
      </button>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div>
        <label htmlFor={`${id}-name`} className={label}>{t("Your name","Tu nombre")}</label>
        <input id={`${id}-name`} className={input} required maxLength={200} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div>
        <label htmlFor={`${id}-email`} className={label}>{t("Email (optional)","Correo electrónico (opcional)")}</label>
        <input id={`${id}-email`} className={input} type="email" maxLength={320} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      {fund ? (
        <div>
          <label htmlFor={`${id}-amount`} className={label}>{t("Amount","Importe")} ({currency})</label>
          <input id={`${id}-amount`} className={input} required inputMode="decimal" placeholder="50" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      ) : left > 1 ? (
        <div>
          <label htmlFor={`${id}-qty`} className={label}>{t("How many?","¿Cuántos?")}</label>
          <select id={`${id}-qty`} className={input} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))}>
            {Array.from({ length: Math.min(left, 20) }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </div>
      ) : null}
      <div>
        <label htmlFor={`${id}-message`} className={label}>{t("Message for the couple (optional)","Mensaje para la pareja (opcional)")}</label>
        <textarea id={`${id}-message`} className={input} rows={2} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      {error ? <p className="text-sm text-w-accent" role="alert">{feedback(error)}</p> : null}
      <button type="submit" className={primary} disabled={busy}>
        {busy ? t("Saving…","Guardando…") : fund ? t("Confirm contribution","Confirmar aportación") : t("Confirm gift","Confirmar regalo")}
      </button>
      <button type="button" className={`${quiet} block w-full text-center`} onClick={() => { setOpen(false); setError(null); }}>
        {t("Cancel","Cancelar")}
      </button>
    </form>
  );
}
