import { Link, createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Monitor, Smartphone, Trash2, Upload } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import { currentTranslations, pagePhrases } from "@/lib/site-types";
import { spanishTitles } from "@/components/site/language";
import { ListEditor } from "@/components/ListEditor";
import { SiteFrame, SitePageView, type RenderLink } from "@/components/site/WeddingSite";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useWedding, weddingQuery } from "@/hooks/use-wedding";
import { guestDataQuery, guestPostsQuery, pagesQuery, registryQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { signPhotoPaths, uploadPhoto } from "@/lib/photos";
import { isSafeLink, registryProgress } from "@/lib/wedding-rules";
import { validRegistry, contentForSave, isPageType, parseContent, type PageContent, type PageType, type SiteData } from "@/lib/site-types";
import { ACCENTS, FONT_PAIRS, THEMES } from "@/lib/themes";

export const Route = createFileRoute("/_authenticated/dashboard/website")({
  head: () => ({ meta: [
    { title: "Website — Nupitals" },
    { name: "description", content: "Edit and preview your wedding website." },
    { property: "og:title", content: "Website — Nupitals" },
    { property: "og:description", content: "Edit and preview your wedding website." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: WebsiteEditor,
});

interface DraftPage {
  id: string;
  type: PageType;
  title: string;
  visible: boolean;
  content: PageContent;
}

const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const COVER_LAYOUTS: { id: PageContent["coverLayout"]; name: string }[] = [
  { id: "theme", name: "Design default" },
  { id: "overlay", name: "Names over the photo" },
  { id: "split", name: "Photo beside the names" },
  { id: "stacked", name: "Photo below the names" },
];

function WebsiteEditor() {
  const wedding = useWedding();
  const queryClient = useQueryClient();
  const { data: pageRows } = useSuspenseQuery(pagesQuery(wedding.id));
  const { data: registry } = useSuspenseQuery(registryQuery(wedding.id));
  const { data: guestPosts } = useSuspenseQuery(guestPostsQuery(wedding.id));
  const { data: guestData } = useSuspenseQuery(guestDataQuery(wedding.id));

  const [theme, setTheme] = useState(wedding.theme);
  const [accent, setAccent] = useState(wedding.accent);
  const [fontPair, setFontPair] = useState(wedding.font_pair);
  const [hero, setHero] = useState<string | null>(wedding.hero_image_url);
  const [pages, setPages] = useState<DraftPage[]>(() =>
    pageRows.flatMap((p) => (isPageType(p.type) ? [{ id: p.id, type: p.type, title: p.title, visible: p.visible, content: parseContent(p.content) }] : [])),
  );
  // Pages can be shown or hidden from other dashboard screens while this editor is open.
  useEffect(() => {
    setPages((draft) => draft.map((p) => ({ ...p, visible: pageRows.find((r) => r.id === p.id)?.visible ?? p.visible })));
  }, [pageRows]);
  const [selected, setSelected] = useState<PageType>("home");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [view, setView] = useState<"edit" | "preview">("edit");
  const [device, setDevice] = useState<"phone" | "desktop">("desktop");

  // Stored photos are private; fetch viewing links for the ones this site uses.
  useEffect(() => {
    const paths = [wedding.hero_image_url ?? "", ...pageRows.flatMap((p) => parseContent(p.content).photos.map((ph) => ph.path)), ...registry.items.map((i) => i.photo_path ?? ""), ...guestPosts.map((g) => (g.status === "approved" ? (g.photo_path ?? "") : ""))];
    signPhotoPaths(paths)
      .then((signed) => setUrls((prev) => ({ ...signed, ...prev })))
      .catch(() => toast.error("Some photos couldn't be loaded."));
  }, [wedding.hero_image_url, pageRows, registry.items, guestPosts]);

  const page = pages.find((p) => p.type === selected) ?? pages[0];
  const touch = () => setDirty(true);
  const patchPage = (type: PageType, patch: Partial<DraftPage>) => {
    setPages((prev) => prev.map((p) => (p.type === type ? { ...p, ...patch } : p)));
    touch();
  };
  const patchContent = (patch: Partial<PageContent>) => {
    if (page) patchPage(page.type, { content: { ...page.content, ...patch } });
  };
  const move = (index: number, by: number) => {
    setPages((prev) => {
      const next = [...prev];
      const a = next[index];
      const b = next[index + by];
      if (!a || !b) return prev;
      next[index] = b;
      next[index + by] = a;
      return next;
    });
    touch();
  };

  async function onUpload(files: FileList | null, target: "hero" | "gallery") {
    if (!files || files.length === 0) return;
    setUploading(true);
    const paths: string[] = [];
    try {
      for (const file of Array.from(files)) paths.push(await uploadPhoto(wedding.id, file));
      const signed = await signPhotoPaths(paths);
      setUrls((prev) => ({ ...prev, ...signed }));
      if (target === "hero") setHero(paths[0] ?? null);
      else {
        const photosPage = pages.find((p) => p.type === "photos");
        if (photosPage) patchPage("photos", { content: { ...photosPage.content, photos: [...photosPage.content.photos, ...paths.map((path) => ({ path, url: "", caption: "" }))] } });
      }
      touch();
    } catch {
      if (paths.length) await supabase.storage.from("wedding-photos").remove(paths);
      toast.error("That photo couldn't be uploaded. Choose a still JPEG, PNG or WebP up to 8 MB and 48 megapixels.");
    } finally {
      setUploading(false);
    }
  }


  async function save() {
    const stream = pages.find(p => p.type === "schedule")?.content.streamUrl;
    const travel = pages.find(p => p.type === "travel")?.content;
    if ((stream && !isSafeLink(stream)) || travel?.activities.some(a => !a.name.trim() || (a.url && !isSafeLink(a.url)))) {
      toast.error("Name each activity and use https:// links for activities and the livestream.");
      return;
    }
    if (pages.find((p) => p.type === "home")?.content.registries.some((r) => !validRegistry(r))) {
      toast.error("Give each registry on Home a name and an https:// link, or remove it.");
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.rpc("save_site_design", {
        site: wedding.id,
        design: { theme, accent, font_pair: fontPair, hero_image_url: hero },
        pages: pages.map((p, pos) => ({
          id: p.id, title: p.title.trim() || p.type, visible: p.visible, pos,
          content: contentForSave({
            ...p.content,
            translations: currentTranslations(p.content, p.type, site.events, site.registry.items),
          }),
        })),
      });
      if (error) throw error;
      await Promise.all([queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey }), queryClient.invalidateQueries({ queryKey: pagesQuery(wedding.id).queryKey })]);
      setDirty(false);
      toast.success("Your website is saved");
    } catch {
      toast.error("We couldn't save your changes. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function setPublished(published: boolean) {
    const { error } = await supabase.from("weddings").update({ published }).eq("id", wedding.id);
    if (error) {
      toast.error("We couldn't change that. Please try again.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: weddingQuery.queryKey });
    toast.success(published ? "Your site is live" : "Your site is hidden from guests");
  }

  const site: SiteData = useMemo(() => {
    const approved = guestPosts.filter((p) => p.status === "approved");
    const toPost = (p: (typeof guestPosts)[number]) => ({ id: p.id, name: p.name, body: p.body, artist: p.artist, photoUrl: p.photo_path ? (urls[p.photo_path] ?? null) : null, createdAt: p.created_at });
    const homeContent = pages.find((p) => p.type === "home")?.content;
    return {
      slug: wedding.slug,
      partnerOne: wedding.partner_one,
      partnerTwo: wedding.partner_two,
      weddingDate: wedding.wedding_date,
      location: wedding.location,
      theme,
      accent,
      fontPair,
      heroImageUrl: hero ? (urls[hero] ?? null) : null,
      coverLayout: homeContent && homeContent.coverLayout !== "theme" ? homeContent.coverLayout : null,
      showCountdown: homeContent?.showCountdown ?? true,
      showBranding: homeContent?.showBranding ?? false,
      rsvpDeadline: wedding.rsvp_deadline,
      pages: pages
        .filter((p) => p.visible)
        .map((p) => ({ type: p.type, title: p.title, content: { ...p.content, photos: p.content.photos.map((ph) => ({ ...ph, url: urls[ph.path] ?? "" })).filter((ph) => ph.url) } })),
      events: guestData.events.filter((e) => e.invite_all).map((e) => ({ id: e.id, name: e.name, startsAt: e.starts_at, venue: e.venue, address: e.address, description: e.description })),
      guestPosts: {
        notes: approved.filter((p) => p.kind === "note").map(toPost),
        songs: approved.filter((p) => p.kind === "song").map(toPost),
        photos: approved.filter((p) => p.kind === "photo").map(toPost).filter((p) => p.photoUrl),
        photosOpen: wedding.guest_photos_open,
      },
      registry: {
        currency: wedding.currency,
        items: registry.items.map((item) => {
          const progress = registryProgress(item, registry.gifts);
          return { id: item.id, kind: item.kind === "fund" ? ("fund" as const) : ("gift" as const), title: item.title, description: item.description, url: isSafeLink(item.url) ? item.url : "", photoUrl: item.photo_path ? (urls[item.photo_path] ?? null) : null, priceCents: item.price_cents, quantity: item.quantity, claimed: progress.claimed, raisedCents: progress.raisedCents };
        }),
      },
    };
  }, [wedding, theme, accent, fontPair, hero, urls, pages, guestData.events, registry, guestPosts]);

  const previewPage: PageType = site.pages.some((p) => p.type === selected) ? selected : "home";
  const renderLink: RenderLink = (type, label, className, current) => (
    <button key={type} type="button" aria-current={current ? "page" : undefined} className={className} onClick={() => setSelected(type)}>
      {label}
    </button>
  );

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <h1 className="truncate text-4xl">Website</h1>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={wedding.published} onCheckedChange={setPublished} aria-label="Published" />
            <span className="hidden sm:inline">{wedding.published ? "Published" : "Not published"}</span>
          </label>
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? "Saving…" : dirty ? "Save changes" : "Saved"}
          </Button>
        </div>
      </div>

      <div className="mt-4 flex gap-1 rounded-full border bg-card p-1 lg:hidden" role="tablist" aria-label="Editor view">
        {(["edit", "preview"] as const).map((v) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} onClick={() => setView(v)} className={`flex-1 rounded-full py-1.5 text-sm ${view === v ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
            {v === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
      </div>

      <div className="mt-4 grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        <div className={`space-y-6 ${view === "preview" ? "hidden lg:block" : ""}`}>
          <section className="rounded-lg border bg-card p-4">
            <h2 className="text-2xl">Design</h2>
            <div className="mt-3 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Design">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.id}
                  onClick={() => {
                    setTheme(t.id);
                    touch();
                  }}
                  className={`rounded-md border p-2 text-left ${theme === t.id ? "border-primary ring-1 ring-primary" : ""}`}
                >
                  <span className="flex h-8 overflow-hidden rounded-sm border" aria-hidden="true">
                    <span className="flex-1" style={{ background: t.vars.bg }} />
                    <span className="flex-1" style={{ background: t.vars.accent }} />
                    <span className="flex-1" style={{ background: t.vars.fg }} />
                  </span>
                  <span className="mt-1.5 flex items-center justify-between gap-1 text-sm font-medium">
                    {t.name}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="accent">Color</Label>
                <select
                  id="accent"
                  className={selectClass}
                  value={accent}
                  onChange={(e) => {
                    setAccent(e.target.value);
                    touch();
                  }}
                >
                  {ACCENTS.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="fonts">Fonts</Label>
                <select
                  id="fonts"
                  className={selectClass}
                  value={fontPair}
                  onChange={(e) => {
                    setFontPair(e.target.value);
                    touch();
                  }}
                >
                  {FONT_PAIRS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-4 space-y-1">
              <Label htmlFor="hero-upload">Cover photo</Label>
              <div className="flex items-center gap-2">
                <Input id="hero-upload" type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={(e) => void onUpload(e.target.files, "hero")} />
                {hero ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove cover photo"
                    onClick={() => {
                      setHero(null);
                      touch();
                    }}
                  >
                    <Trash2 />
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">{hero ? "Your own photo is in use." : "A sample photo shows until you add your own."}</p>
            </div>
          </section>

          <section className="rounded-lg border bg-card p-4">
            <h2 className="text-2xl">Pages</h2>
            <ul className="mt-3 space-y-1">
              {pages.map((p, i) => (
                <li key={p.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md px-2 py-1 ${selected === p.type ? "bg-secondary" : ""}`}>
                  <button type="button" className="truncate py-1 text-left text-sm font-medium" aria-current={selected === p.type} onClick={() => setSelected(p.type)}>
                    {p.title}
                  </button>
                  <div className="flex items-center gap-0.5">
                    <Button type="button" variant="ghost" size="icon" className="size-7" disabled={i === 0} aria-label={`Move ${p.title} up`} onClick={() => move(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button type="button" variant="ghost" size="icon" className="size-7" disabled={i === pages.length - 1} aria-label={`Move ${p.title} down`} onClick={() => move(i, 1)}>
                      <ArrowDown />
                    </Button>
                    <Switch checked={p.visible} disabled={p.type === "home"} aria-label={`Show ${p.title}`} onCheckedChange={(v) => patchPage(p.type, { visible: v })} />
                  </div>
                </li>
              ))}
            </ul>
          </section>

          {page ? (
            <section className="space-y-4 rounded-lg border bg-card p-4">
              <h2 className="text-2xl">Edit: {page.title}</h2>
              {page.type==="home" && <label className="flex items-center justify-between gap-3 text-sm">
                Offer Spanish to guests
                <Switch checked={page.content.spanish} onCheckedChange={spanish=>patchContent({spanish})}/>
              </label>}
              {pages.some(p=>p.type==="home" && p.content.spanish) && <details className="rounded-lg border p-3">
                <summary className="cursor-pointer">Spanish translation</summary>
                <p className="my-2 text-xs text-muted-foreground">Translate the text on this page. Guests see your original wording where a translation is blank.</p>
                <label className="text-sm">Page title
                  <Input value={page.content.spanishTitle} placeholder={spanishTitles[page.type]} onChange={e=>patchContent({spanishTitle:e.target.value})}/>
                </label>
                {pagePhrases(page.content, page.type, site.events, site.registry.items).map(original=><label key={original} className="mt-3 block break-words text-sm">
                  {original}
                  <Textarea lang="es" value={page.content.translations.find(item=>item.original===original)?.translation??""}
                    onChange={e=>patchContent({translations:[...page.content.translations.filter(item=>item.original!==original),{original,translation:e.target.value}]})}/>
                </label>)}
              </details>}
              {page.type !== "home" ? (
                <div className="space-y-1">
                  <Label htmlFor="page-title">Page name</Label>
                  <Input id="page-title" value={page.title} onChange={(e) => patchPage(page.type, { title: e.target.value })} />
                </div>
              ) : null}
              {page.type === "home" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="welcome">Welcome message</Label>
                    <Textarea id="welcome" rows={4} value={page.content.welcome} onChange={(e) => patchContent({ welcome: e.target.value })} />
                  </div>
                  <label className="flex items-center justify-between gap-4 text-sm">
                    Show “Made with Nupitals” in the footer
                    <Switch checked={page.content.showBranding} onCheckedChange={(showBranding) => patchContent({ showBranding })} />
                  </label>
                  <h3 className="font-medium">Gift registries</h3>
                  <ListEditor
                    id="registry"
                    items={page.content.registries}
                    empty={{ name: "", url: "", note: "" }}
                    addLabel="Add a registry or fund"
                    fields={[
                      { key: "name", label: "Registry or fund name" },
                      { key: "url", label: "External link (https://)" },
                      { key: "note", label: "Message for guests", multiline: true },
                    ]}
                    onChange={(registries) => patchContent({ registries })}
                  />
                  <div className="space-y-1">
                    <Label htmlFor="cover-layout">Cover layout</Label>
                    <select id="cover-layout" className={selectClass} value={page.content.coverLayout} onChange={(e) => patchContent({ coverLayout: e.target.value as PageContent["coverLayout"] })}>
                      {COVER_LAYOUTS.map((layout) => (
                        <option key={layout.id} value={layout.id}>{layout.name}</option>
                      ))}
                    </select>
                    <p className="text-xs text-muted-foreground">Choose how your names, wedding details and cover photo are arranged.</p>
                  </div>
                  <label className="flex items-center justify-between gap-4 rounded-md border p-3">
                    <span>
                      <span className="block text-sm font-medium">Wedding countdown</span>
                      <span className="block text-xs text-muted-foreground">Show the days to go on your homepage.</span>
                    </span>
                    <Switch checked={page.content.showCountdown} onCheckedChange={(showCountdown) => patchContent({ showCountdown })} aria-label="Show wedding countdown" />
                  </label>
                </>
              ) : null}
              {page.type === "story" ? (
                <div className="space-y-1">
                  <ListEditor id="milestone" items={page.content.milestones} empty={{date:"",title:"",body:""}}
                    addLabel="Add a story milestone" fields={[{key:"date",label:"When"},{key:"title",label:"Milestone"},{key:"body",label:"Memory",multiline:true}]}
                    onChange={milestones=>patchContent({milestones})} />
                  <Label htmlFor="story">Your story</Label>
                  <Textarea id="story" rows={10} value={page.content.body} onChange={(e) => patchContent({ body: e.target.value })} />
                </div>
              ) : null}
              {page.type === "schedule" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="stream">Livestream link (https://)</Label>
                    <Input id="stream" type="url" value={page.content.streamUrl} onChange={e=>patchContent({streamUrl:e.target.value.trim()})} />
                    <Label htmlFor="schedule-note">Note above the schedule (optional)</Label>
                    <Textarea id="schedule-note" rows={3} value={page.content.note} onChange={(e) => patchContent({ note: e.target.value })} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    The schedule lists your events.{" "}
                    <Link to="/dashboard/events" className="text-primary underline underline-offset-4">
                      Edit events
                    </Link>
                  </p>
                </>
              ) : null}
              {page.type === "travel" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="travel">Getting there</Label>
                    <Textarea id="travel" rows={4} value={page.content.body} onChange={(e) => patchContent({ body: e.target.value })} />
                  </div>
                  <ListEditor
                    id="hotel"
                    items={page.content.hotels}
                    empty={{ name: "", address: "", url: "", note: "", bookingCode:"", rate:"", deadline:"" }}
                    addLabel="Add a place to stay"
                    fields={[
                      { key: "name", label: "Hotel name" },
                      { key: "address", label: "Address" },
                      { key: "url", label: "Booking link" },
                      { key: "bookingCode", label: "Room block code" },
                      { key: "rate", label: "Group rate including currency" },
                      { key: "deadline", label: "Book by" },
                      { key: "note", label: "Note", multiline: true },
                    ]}
                    onChange={(hotels) => patchContent({ hotels })}
                  />
                  <ListEditor id="activity" items={page.content.activities} empty={{name:"",url:"",note:""}}
                    addLabel="Add a thing to do" fields={[{key:"name",label:"Activity"},{key:"url",label:"Link"},{key:"note",label:"Recommendation",multiline:true}]}
                    onChange={activities=>patchContent({activities})}/>
                </>
              ) : null}
              {page.type === "contact" && <div className="space-y-2">
                <Label htmlFor="contact-intro">Message above contact form</Label>
                <Textarea id="contact-intro" value={page.content.intro} onChange={e=>patchContent({intro:e.target.value})}/>
                <p className="text-sm">This form is available by direct link. Manage submissions under <Link className="underline" to="/dashboard/guests">Guests</Link>.</p>
              </div>}
              {page.type === "party" ? (
                <ListEditor
                  id="member"
                  items={page.content.members}
                  empty={{ name: "", role: "", bio: "" }}
                  addLabel="Add a person"
                  fields={[
                    { key: "name", label: "Name" },
                    { key: "role", label: "Role (Maid of honor, Best man)" },
                    { key: "bio", label: "A few words", multiline: true },
                  ]}
                  onChange={(members) => patchContent({ members })}
                />
              ) : null}
              {page.type === "faq" ? (
                <ListEditor
                  id="faq"
                  items={page.content.items}
                  empty={{ q: "", a: "" }}
                  addLabel="Add a question"
                  fields={[
                    { key: "q", label: "Question" },
                    { key: "a", label: "Answer", multiline: true },
                  ]}
                  onChange={(items) => patchContent({ items })}
                />
              ) : null}
              {page.type === "guestbook" || page.type === "songs" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="posts-intro">Message above the {page.type === "songs" ? "song requests" : "guestbook"}</Label>
                    <Textarea id="posts-intro" rows={3} value={page.content.intro} onChange={(e) => patchContent({ intro: e.target.value })} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Review what guests send under{" "}
                    <Link to="/dashboard/guestbook" className="text-primary underline underline-offset-4">
                      Guest posts
                    </Link>
                    .
                  </p>
                </>
              ) : null}
              {page.type === "registry" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="registry-intro">Message above the registry</Label>
                    <Textarea id="registry-intro" rows={3} value={page.content.intro} onChange={(e) => patchContent({ intro: e.target.value })} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Gifts and funds are added under{" "}
                    <Link to="/dashboard/registry" className="text-primary underline underline-offset-4">
                      Registry
                    </Link>
                    .
                  </p>
                </>
              ) : null}
              {page.type === "rsvp" ? (
                <>
                  <div className="space-y-1">
                    <Label htmlFor="rsvp-intro">Message above the RSVP form</Label>
                    <Textarea id="rsvp-intro" rows={3} value={page.content.intro} onChange={(e) => patchContent({ intro: e.target.value })} />
                  </div>
                  <p className="text-sm text-muted-foreground">
                    Deadline and questions are set under{" "}
                    <Link to="/dashboard/rsvps" className="text-primary underline underline-offset-4">
                      RSVPs
                    </Link>
                    .
                  </p>
                </>
              ) : null}
              {page.type === "photos" ? (
                <div className="space-y-3">
                  <Label htmlFor="gallery-upload" className="flex items-center gap-2">
                    <Upload className="size-4" aria-hidden="true" /> Add photos
                  </Label>
                  <Input id="gallery-upload" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={uploading} onChange={(e) => void onUpload(e.target.files, "gallery")} />
                  {uploading ? <p className="text-sm text-muted-foreground">Uploading…</p> : null}
                  <ul className="space-y-2">
                    {page.content.photos.map((ph, i) => (
                      <li key={ph.path} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
                        {urls[ph.path] ? <img src={urls[ph.path]} alt="" className="size-12 rounded-sm object-cover" /> : <span className="size-12 rounded-sm bg-muted" />}
                        <Input aria-label={`Caption for photo ${i + 1}`} placeholder="Caption (optional)" value={ph.caption} onChange={(e) => patchContent({ photos: page.content.photos.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)) })} />
                        <Button type="button" variant="ghost" size="icon" aria-label={`Remove photo ${i + 1}`} onClick={() => patchContent({ photos: page.content.photos.filter((_, j) => j !== i) })}>
                          <Trash2 />
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>

        <div className={view === "edit" ? "hidden lg:block" : ""}>
          <div className="mb-2 hidden items-center justify-end gap-1 lg:flex">
            <Button type="button" variant={device === "desktop" ? "secondary" : "ghost"} size="sm" aria-pressed={device === "desktop"} onClick={() => setDevice("desktop")}>
              <Monitor aria-hidden="true" /> Computer
            </Button>
            <Button type="button" variant={device === "phone" ? "secondary" : "ghost"} size="sm" aria-pressed={device === "phone"} onClick={() => setDevice("phone")}>
              <Smartphone aria-hidden="true" /> Phone
            </Button>
          </div>
          <div className={`mx-auto overflow-hidden rounded-lg border shadow-soft ${device === "phone" ? "lg:max-w-[390px]" : ""}`} aria-label="Website preview">
            <SiteFrame site={site} current={previewPage} renderLink={renderLink}>
              <SitePageView
                site={site}
                page={previewPage}
                renderLink={renderLink}
                gift={(item) => (item.kind === "gift" && item.claimed >= item.quantity ? <p className="text-sm text-w-muted">Someone is already giving this.</p> : <p className="rounded-full border border-w-border px-6 py-2.5 text-center text-xs tracking-[0.2em] uppercase text-w-muted">{item.kind === "fund" ? "Contribute" : "I'll give this"}</p>)}
                contact={<p>Guests can share their name, email, phone and mailing address here.</p>}
                post={(kind) => <p className="rounded-sm border border-w-border bg-w-card p-6 text-center text-sm text-w-muted">{kind === "photo" ? "Guests share a photo here." : kind === "song" ? "Guests request a song here." : "Guests sign your guestbook here."}</p>}
                rsvp={<p className="rounded-sm border border-w-border bg-w-card p-6 text-center text-sm text-w-muted">Guests open a personal invitation link and reply for their household.</p>}
              />
            </SiteFrame>
          </div>
        </div>
      </div>
    </div>
  );
}
