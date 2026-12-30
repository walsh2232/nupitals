import { useLanguage } from "./language";
import { ExternalLink, Gift } from "lucide-react";
import type { ReactNode } from "react";

import type { RegistryEntry, SiteData } from "@/lib/site-types";
import { formatMoney } from "@/lib/wedding-rules";

/** The registry as guests see it. `claim` supplies the give/contribute control for one entry. */
export function RegistryList({ registry, claim, translate = (text) => text }: { translate?: (text: string) => string; registry: SiteData["registry"]; claim: (item: RegistryEntry) => ReactNode }) {
  const { t }=useLanguage();
  if (registry.items.length === 0) return <p className="text-center text-w-muted">{t("The registry is coming soon.","Pronto publicaremos la lista.")}</p>;
  return (
    <ul className="grid gap-5 @xl:grid-cols-2 @3xl:grid-cols-3">
      {registry.items.map((item) => {
        const left = item.quantity - item.claimed;
        const goal = item.kind === "fund" && item.priceCents ? item.priceCents : null;
        const percent = goal ? Math.min(100, Math.floor((item.raisedCents / goal) * 100)) : null;
        return (
          <li key={item.id} className="flex flex-col overflow-hidden rounded-sm border border-w-border bg-w-card">
            {item.photoUrl ? (
              <img src={item.photoUrl} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            ) : (
              <div className="flex aspect-[4/3] w-full items-center justify-center bg-w-bg text-w-muted">
                <Gift aria-hidden="true" className="size-10" strokeWidth={1} />
              </div>
            )}
            <div className="flex flex-1 flex-col p-5">
              <p className="text-xs tracking-[0.2em] uppercase text-w-muted">{item.kind === "fund" ? t("Fund","Fondo") : t("Gift","Regalo")}</p>
              <h2 className="mt-1 font-w-display text-2xl [overflow-wrap:anywhere]">{translate(item.title)}</h2>
              {item.description ? <p className="mt-2 whitespace-pre-line text-sm text-w-muted">{translate(item.description)}</p> : null}
              {item.kind === "gift" ? (
                <p className="mt-3 text-sm">
                  {item.priceCents !== null ? <span className="font-medium">{formatMoney(item.priceCents, registry.currency)}</span> : null}
                  {item.priceCents !== null ? " · " : ""}
                  {left <= 0 ? t("Already chosen","Ya elegido") : item.quantity > 1 ? t(`${left} of ${item.quantity} still wanted`, `Quedan ${left} de ${item.quantity}`) : t("Still wanted","Disponible")}
                </p>
              ) : (
                <div className="mt-3 text-sm">
                  {goal ? (
                    <>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-w-border" role="progressbar" aria-label={`${item.title} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent ?? 0}>
                        <div className="h-full bg-w-accent" style={{ width: `${percent ?? 0}%` }} />
                      </div>
                      <p className="mt-2">
                        <span className="font-medium">{formatMoney(item.raisedCents, registry.currency)}</span> {t("of","de")} {formatMoney(goal, registry.currency)}
                      </p>
                    </>
                  ) : item.raisedCents > 0 ? (
                    <p>
                      <span className="font-medium">{formatMoney(item.raisedCents, registry.currency)}</span> {t("given so far","aportados")}
                    </p>
                  ) : null}
                </div>
              )}
              {item.url && item.kind === "gift" ? (
                <a href={item.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm text-w-accent underline underline-offset-4">
                  <ExternalLink aria-hidden="true" className="size-3.5" /> {t("View at","Ver en")} {new URL(item.url).hostname.replace(/^www\./, "")}
                </a>
              ) : null}
              <div className="mt-auto pt-5">{claim(item)}</div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
