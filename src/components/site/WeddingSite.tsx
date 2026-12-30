import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { CalendarDays, ExternalLink, MapPin } from "lucide-react";

import { LanguageContext, spanishContent, spanishTitles, translatePhrases, useLanguage } from "./language";
import defaultHeroAsset from "@/assets/hero-couple.asset.json";
import { GuestbookList, GuestPhotoGrid, SongList, type GuestPostKind } from "@/components/site/GuestPosts";
import { RegistryList } from "@/components/site/Registry";
import { getTheme, themeStyle } from "@/lib/themes";
import { validRegistry, formatEventTime, formatWeddingDate, type PageType, type RegistryEntry, type SiteData } from "@/lib/site-types";
import { directionsUrl, eventCalendar, isSafeLink } from "@/lib/wedding-rules";

const defaultHero = defaultHeroAsset.url;

export type RenderLink = (type: PageType, label: ReactNode, className: string, current?: boolean) => ReactNode;

function Countdown({ date }: { date: string | null }) {
  const {t}=useLanguage();
  // Computed after mount: the server and the visitor may be on different days.
  const [days, setDays] = useState<number | null>(null);
  useEffect(() => {
    if (!date) return;
    const target = new Date(`${date}T00:00:00`).getTime();
    setDays(Math.ceil((target - Date.now()) / 86_400_000));
  }, [date]);
  if (days === null) return null;
  if (days < 0) return <p className="text-sm tracking-[0.2em] uppercase text-w-muted">{t("Just married","Recién casados")}</p>;
  if (days === 0) return <p className="text-sm tracking-[0.2em] uppercase text-w-accent">{t("Today is the day","Hoy es el gran día")}</p>;
  return (
    <p className="text-sm tracking-[0.2em] uppercase text-w-muted">
      <span className="text-w-accent">{days}</span> {days === 1 ? t("day to go","día para la boda") : t("days to go","días para la boda")}
    </p>
  );
}

function Names({ site, className }: { site: SiteData; className?: string }) {
  return (
    <h1 className={`font-w-display leading-[0.95] ${className ?? ""}`}>
      {site.partnerOne} <span className="italic opacity-70">&amp;</span> {site.partnerTwo}
    </h1>
  );
}

function Cover({ site, renderLink, hasRsvp }: { site: SiteData; renderLink: RenderLink; hasRsvp: boolean }) {
  const {locale,t}=useLanguage();
  const layout = site.coverLayout ?? getTheme(site.theme).cover;
  const image = site.heroImageUrl ?? defaultHero;
  const meta = (
    <p className="mt-5 text-sm tracking-[0.25em] uppercase">
      {formatWeddingDate(site.weddingDate,locale)}
      {site.location ? <span> · {site.location}</span> : null}
    </p>
  );
  const cta = hasRsvp
    ? renderLink("rsvp", t("RSVP","Confirmar asistencia"), "mt-8 inline-flex items-center justify-center rounded-full bg-w-accent px-8 py-3 text-sm tracking-[0.2em] uppercase text-w-accent-fg transition-opacity hover:opacity-90")
    : null;

  if (layout === "overlay") {
    return (
      <section className="relative isolate flex min-h-[70vh] items-end justify-center overflow-hidden px-6 pb-16 pt-32 text-center">
        <img src={image} alt="" fetchPriority="high" width={1536} height={1024} className="absolute inset-0 -z-20 size-full object-cover" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-w-bg via-w-bg/60 to-transparent" />
        <div>
          <Names site={site} className="text-5xl @xl:text-7xl" />
          {meta}
          {cta}
        </div>
      </section>
    );
  }
  if (layout === "split") {
    return (
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-12 @3xl:grid-cols-2 @3xl:py-20">
        <div className="text-center @3xl:text-left">
          <Names site={site} className="text-5xl @xl:text-7xl" />
          {meta}
          {cta}
        </div>
        <img src={image} alt={`${site.partnerOne} and ${site.partnerTwo}`} fetchPriority="high" width={1536} height={1024} className="aspect-[4/5] w-full rounded-t-full object-cover" />
      </section>
    );
  }
  return (
    <section className="mx-auto max-w-5xl px-6 py-12 text-center @3xl:py-16">
      <Names site={site} className="text-5xl @xl:text-7xl" />
      {meta}
      <img src={image} alt={`${site.partnerOne} and ${site.partnerTwo}`} fetchPriority="high" width={1536} height={1024} className="mt-10 aspect-[16/9] w-full rounded-sm object-cover" />
      {cta}
    </section>
  );
}

const eventLink = "text-w-accent underline underline-offset-4";

/** Calendar and map links for one event; shown on the schedule and after a guest replies. */
export function EventLinks({ site, event }: { site: SiteData; event: SiteData["events"][number] }) {
  const {t}=useLanguage();
  const cal = eventCalendar(event, `${site.partnerOne} & ${site.partnerTwo}`);
  const map = directionsUrl(event.venue, event.address);
  if (!cal && !map) return null;
  return (
    <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {cal ? (
        <>
          <a href={cal.google} target="_blank" rel="noreferrer" className={eventLink}>
            {t("Add to Google Calendar","Añadir a Google Calendar")}
          </a>
          <a href={cal.ics} download={cal.filename} className={eventLink}>
            {t("Apple or Outlook calendar","Calendario de Apple o Outlook")}
          </a>
        </>
      ) : null}
      {map ? (
        <a href={map} target="_blank" rel="noreferrer" className={eventLink}>
          {t("Get directions","Cómo llegar")}
        </a>
      ) : null}
    </p>
  );
}

function PageHeading({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="mx-auto max-w-2xl px-6 pt-14 pb-8 text-center">
      <h1 className="font-w-display text-4xl @xl:text-5xl">{title}</h1>
      <div className="mx-auto mt-5 h-px w-16 bg-w-accent" />
      {sub ? <p className="mt-5 whitespace-pre-line text-w-muted">{sub}</p> : null}
    </header>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-center text-w-muted">{children}</p>;
}

export function SitePageView({ site, page, renderLink, rsvp, gift, post, contact }: { site: SiteData; page: PageType; renderLink: RenderLink; rsvp: ReactNode; contact?: ReactNode; gift?: (item: RegistryEntry) => ReactNode; post?: (kind: GuestPostKind) => ReactNode }) {
  const {locale,t}=useLanguage();
  const current = site.pages.find((p) => p.type === page);
  if (!current) return <div className="px-6 py-24 text-center text-w-muted">This page isn't available.</div>;
  const c = locale==="es"?spanishContent(current.content):current.content;
  const title = t(current.title, c.spanishTitle.trim() || spanishTitles[page]);
  const translate = locale === "es" ? translatePhrases(c) : (value: string) => value;
  const hasRsvp = site.pages.some((p) => p.type === "rsvp");

  if (page === "home") {
    const registries = c.registries.filter(validRegistry);
    return (
      <>
        <Cover site={site} renderLink={renderLink} hasRsvp={hasRsvp} />
        <section className="mx-auto max-w-2xl px-6 py-14 text-center">
          {site.showCountdown ? <Countdown date={site.weddingDate} /> : null}
          {c.welcome ? <p className="mt-6 whitespace-pre-line font-w-display text-2xl leading-relaxed @xl:text-3xl">{c.welcome}</p> : null}
        </section>
        {registries.length > 0 && (
          <section className="mx-auto max-w-3xl px-6 py-10 text-center">
            <h2 className="font-w-display text-4xl">{t("Gift registry","Lista de regalos")}</h2>
            <div className="mt-6 grid gap-4 @xl:grid-cols-2">
              {registries.map((r, i) => (
                <div key={i} className="rounded-sm border border-w-border bg-w-card p-6">
                  <a className="break-words font-w-display text-2xl text-w-accent underline underline-offset-4" href={r.url.trim()} target="_blank" rel="noopener noreferrer">{r.name}</a>
                  {r.note && <p className="mt-3 whitespace-pre-line">{r.note}</p>}
                  <p className="mt-3 break-all text-sm text-w-muted">{new URL(r.url.trim()).hostname}</p>
                </div>
              ))}
            </div>
          </section>
        )}
        {site.events.length > 0 ? (
          <section className="mx-auto max-w-3xl px-6 pb-20">
            <div className="grid gap-4 @xl:grid-cols-2">
              {site.events.slice(0, 2).map((e) => (
                <div key={e.id} className="rounded-sm border border-w-border bg-w-card p-6 text-center">
                  <h2 className="font-w-display text-2xl">{e.name}</h2>
                  <p className="mt-2 text-sm text-w-muted">{formatEventTime(e.startsAt,locale)}</p>
                  {e.venue ? <p className="mt-1 text-sm text-w-muted">{e.venue}</p> : null}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </>
    );
  }

  return (
    <div className="pb-20">
      {page === "story" ? (
        <>
          <PageHeading title={title} />
          <div className="mx-auto max-w-2xl px-6">
            {c.body ? <p className="whitespace-pre-line text-lg leading-relaxed">{c.body}</p> : !c.milestones.length && <Empty>{t("Our story is coming soon.","Pronto compartiremos nuestra historia.")}</Empty>}
            <ol className="mt-8 space-y-7 border-l border-w-border pl-6">
              {c.milestones.map((m,i)=><li className="relative" key={i}>
                <span className="absolute -left-[29px] top-2 size-2 rounded-full bg-w-accent" />
                <p className="text-sm text-w-muted">{m.date}</p>
                <h2 className="font-w-display text-2xl">{m.title}</h2>
                <p className="mt-2 whitespace-pre-line">{m.body}</p>
              </li>)}
            </ol>
          </div>
        </>
      ) : null}

      {page === "schedule" ? (
        <>
          <PageHeading title={title} sub={c.note} />
          <div className="mx-auto max-w-2xl space-y-4 px-6">
            {isSafeLink(c.streamUrl) && <a className="block rounded-full bg-w-accent px-5 py-3 text-center text-w-accent-fg" href={c.streamUrl} target="_blank" rel="noreferrer">{t("Watch the livestream","Ver la transmisión en directo")}</a>}
            {site.events.length === 0 && !isSafeLink(c.streamUrl) ? <Empty>{t("The schedule is coming soon.","Pronto publicaremos el programa.")}</Empty> : null}
            {site.events.map((e) => (
              <article key={e.id} className="rounded-sm border border-w-border bg-w-card p-6">
                <h2 className="font-w-display text-2xl">{translate(e.name)}</h2>
                <p className="mt-3 flex items-start gap-2 text-sm text-w-muted">
                  <CalendarDays className="mt-0.5 size-4 shrink-0 text-w-accent" aria-hidden="true" />
                  {formatEventTime(e.startsAt,locale)}
                </p>
                {e.venue || e.address ? (
                  <p className="mt-2 flex items-start gap-2 text-sm text-w-muted">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-w-accent" aria-hidden="true" />
                    <span>
                      {e.venue}
                      {e.venue && e.address ? ", " : ""}
                      {e.address}
                    </span>
                  </p>
                ) : null}
                {e.description ? <p className="mt-4 whitespace-pre-line">{translate(e.description)}</p> : null}
                <EventLinks site={site} event={e} />
              </article>
            ))}
          </div>
        </>
      ) : null}

      {page === "travel" ? (
        <>
          <PageHeading title={title} sub={c.body} />
          <div className="mx-auto grid max-w-3xl gap-4 px-6 @xl:grid-cols-2">
            {c.hotels.map((h, i) => (
              <article key={i} className="rounded-sm border border-w-border bg-w-card p-6">
                <h2 className="font-w-display text-2xl">{h.name}</h2>
                {h.address ? <p className="mt-2 text-sm text-w-muted">{h.address}</p> : null}
                {h.rate && <p className="mt-3">{h.rate}</p>}
                {h.bookingCode && <p className="mt-2 text-sm">{t("Booking code","Código de reserva")} <strong>{h.bookingCode}</strong></p>}
                {h.deadline && <p className="mt-1 text-sm text-w-muted">{t("Book by","Reserva antes del")} {h.deadline}</p>}
                {h.note ? <p className="mt-3 whitespace-pre-line text-sm">{h.note}</p> : null}
                {/^https?:\/\//.test(h.url) ? (
                  <a href={h.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm text-w-accent underline underline-offset-4">
                    {t("Book a room","Reservar habitación")} <ExternalLink className="size-3.5" aria-hidden="true" />
                  </a>
                ) : null}
              </article>
            ))}
          </div>
        </>
      ) : null}

      {page === "travel" && c.activities.length > 0 && <section className="mx-auto mt-10 max-w-3xl space-y-5 px-6">
        <h2 className="font-w-display text-3xl">{t("Things to do","Actividades")}</h2>
        {c.activities.map((a,i)=><article className="border-t border-w-border pt-4" key={i}>
          <h3 className="font-w-display text-xl">{isSafeLink(a.url) ? <a className="text-w-accent underline underline-offset-4" target="_blank" rel="noreferrer" href={a.url}>{a.name}</a>:a.name}</h3>
          <p className="mt-1 whitespace-pre-line">{a.note}</p>
        </article>)}
      </section>}
      {page === "contact" && <><PageHeading title={title} sub={c.intro}/><div className="mx-auto max-w-lg px-6">{contact}</div></>}
      {page === "party" ? (
        <>
          <PageHeading title={title} />
          <div className="mx-auto grid max-w-3xl gap-4 px-6 @xl:grid-cols-2">
            {c.members.length === 0 ? <div className="@xl:col-span-2"><Empty>{t("Meet the wedding party soon.","Pronto conocerás al cortejo.")}</Empty></div> : null}
            {c.members.map((m, i) => (
              <article key={i} className="rounded-sm border border-w-border bg-w-card p-6 text-center">
                <h2 className="font-w-display text-2xl">{m.name}</h2>
                {m.role ? <p className="mt-1 text-xs tracking-[0.2em] uppercase text-w-accent">{m.role}</p> : null}
                {m.bio ? <p className="mt-3 whitespace-pre-line text-sm text-w-muted">{m.bio}</p> : null}
              </article>
            ))}
          </div>
        </>
      ) : null}

      {page === "photos" ? (
        <>
          <PageHeading title={title} />
          <div className="mx-auto max-w-5xl px-6">
            {c.photos.length === 0 && site.guestPosts.photos.length === 0 && !site.guestPosts.photosOpen ? <Empty>{t("Photos are coming soon.","Pronto habrá fotos.")}</Empty> : null}
            <div className="grid grid-cols-2 gap-3 @3xl:grid-cols-3">
              {c.photos.map((p, i) => (
                <figure key={i}>
                  <img src={p.url} alt={p.caption || "Wedding photo"} loading="lazy" className="aspect-square w-full rounded-sm object-cover" />
                  {p.caption ? <figcaption className="mt-1.5 text-center text-xs text-w-muted">{p.caption}</figcaption> : null}
                </figure>
              ))}
            </div>
            {site.guestPosts.photosOpen || site.guestPosts.photos.length > 0 ? (
              <section className="mt-14" aria-labelledby="guest-photos">
                <h2 id="guest-photos" className="text-center font-w-display text-3xl">
                  {t("From our guests","De nuestros invitados")}
                </h2>
                {site.guestPosts.photosOpen ? (
                  <div className="mx-auto mt-6 max-w-xl">
                    <p className="mb-4 text-center text-w-muted">{t("Share your photos of the celebration with us.","Comparte tus fotos de la celebración.")}</p>
                    {post?.("photo")}
                  </div>
                ) : null}
                <div className="mt-8">
                  <GuestPhotoGrid photos={site.guestPosts.photos} />
                </div>
              </section>
            ) : null}
          </div>
        </>
      ) : null}

      {page === "guestbook" ? (
        <>
          <PageHeading title={title} sub={c.intro} />
          <div className="mx-auto max-w-2xl space-y-10 px-6">
            {post?.("note")}
            <GuestbookList notes={site.guestPosts.notes} />
          </div>
        </>
      ) : null}

      {page === "songs" ? (
        <>
          <PageHeading title={title} sub={c.intro} />
          <div className="mx-auto max-w-2xl space-y-10 px-6">
            {post?.("song")}
            <SongList songs={site.guestPosts.songs} />
          </div>
        </>
      ) : null}

      {page === "faq" ? (
        <>
          <PageHeading title={title} />
          <dl className="mx-auto max-w-2xl divide-y divide-w-border px-6">
            {c.items.length === 0 ? <Empty>{t("Questions and answers are coming soon.","Pronto publicaremos las preguntas frecuentes.")}</Empty> : null}
            {c.items.map((item, i) => (
              <div key={i} className="py-6">
                <dt className="font-w-display text-2xl">{item.q}</dt>
                <dd className="mt-2 whitespace-pre-line text-w-muted">{item.a}</dd>
              </div>
            ))}
          </dl>
        </>
      ) : null}

      {page === "rsvp" ? (
        <>
          <PageHeading title={title} sub={c.intro} />
          <div className="mx-auto max-w-xl px-6">{rsvp}</div>
        </>
      ) : null}

      {page === "registry" ? (
        <>
          <PageHeading title={title} sub={c.intro} />
          <div className="mx-auto max-w-5xl px-6">
            <RegistryList registry={site.registry} translate={translate} claim={gift ?? (() => null)} />
          </div>
        </>
      ) : null}
    </div>
  );
}

export function SiteFrame({ site, current, renderLink, children, className }: { site: SiteData; current: PageType | null; renderLink: RenderLink; children: ReactNode; className?: string }) {
  const [choice,setChoice]=useState<{slug:string;locale:"en"|"es"}|null>(null);
  const bilingual=site.pages.some(p=>p.type==="home" && p.content.spanish);
  const locale = bilingual && choice?.slug === site.slug ? choice.locale : "en";
  const languageKey = "nupitals-language:" + site.slug;
  useEffect(() => {
    if (!bilingual) return;
    try {
      if (sessionStorage.getItem(languageKey) === "es") setChoice({ slug: site.slug, locale: "es" });
    } catch {
      // Language selection also works when browser storage is unavailable.
    }
  }, [bilingual, languageKey, site.slug]);

  function switchLanguage(value: string) {
    const locale = value === "es" ? "es" : "en";
    setChoice({ slug: site.slug, locale });
    try {
      sessionStorage.setItem(languageKey, locale);
    } catch {
      // Keep the choice in memory for this visit.
    }
  }
  return (
    <LanguageContext.Provider value={locale}>
    <div lang={locale} style={themeStyle(site.theme, site.accent, site.fontPair) as CSSProperties} className={`@container min-h-full bg-w-bg font-w-body text-w-fg ${className ?? ""}`}>
      <header className="border-b border-w-border">
        <div className="mx-auto max-w-6xl px-4 pt-5 text-center">
          {renderLink("home", <span className="font-w-display text-2xl">{site.partnerOne} &amp; {site.partnerTwo}</span>, "inline-block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-w-fg")}
        </div>
        {bilingual && <div className="mt-3 text-center">
          <select aria-label="Language / Idioma" value={locale} onChange={(e) => switchLanguage(e.target.value)} className="rounded-full border border-w-border bg-w-bg px-3 py-1 text-sm text-w-fg">
            <option value="en">English</option><option value="es">Español</option>
          </select>
        </div>}
        <nav aria-label="Wedding site">
          <ul className="mx-auto flex max-w-6xl flex-wrap justify-center gap-1.5 px-4 py-3">
            {site.pages.filter(p=>p.type!=="contact").map((p) => (
              <li key={p.type} className="min-w-0 max-w-full">
                {renderLink(
                  p.type,
                  locale==="es" ? p.content.spanishTitle.trim()||spanishTitles[p.type] : p.title,
                  `flex min-h-10 items-center rounded-full px-3 py-1.5 text-center text-xs tracking-[0.15em] uppercase transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-w-fg [overflow-wrap:anywhere] ${p.type === current ? "bg-w-accent text-w-accent-fg" : "text-w-muted hover:text-w-fg"}`,
                  p.type === current,
                )}
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main>{children}</main>
      <footer className="border-t border-w-border px-6 py-10 text-center">
        <p className="font-w-display text-2xl">
          {site.partnerOne} &amp; {site.partnerTwo}
        </p>
        <p className="mt-1 text-xs tracking-[0.2em] uppercase text-w-muted">{formatWeddingDate(site.weddingDate,locale)}</p>
        {site.showBranding ? (
          <p className="mt-6 text-xs text-w-muted">
            Made with{" "}
            <a href="/" target="_blank" rel="noreferrer" className="underline underline-offset-4">
              Nupitals
            </a>{" "}
            · free wedding websites and RSVPs
          </p>
        ) : null}
      </footer>
    </div>
    </LanguageContext.Provider>
  );
}
