import { QRCodeSVG } from "qrcode.react";
import { useState, type CSSProperties } from "react";
import { Printer, QrCode, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useWedding } from "@/hooks/use-wedding";
import { formatWeddingDate } from "@/lib/site-types";
import { themeStyle } from "@/lib/themes";

interface CardProps {
  household: string;
  url: string;
  heading: string;
  subject: string;
  body: string;
  photoSharing?: boolean;
}

export function InvitationCard({ household, url, heading, subject, body, photoSharing = false }: CardProps) {
  const wedding = useWedding();
  const [open, setOpen] = useState(false);
  async function share() {
    try {
      await navigator.share({ title: subject, text: body, url });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) toast.error("Use Copy message to share this invitation.");
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`QR card for ${household}`}><QrCode aria-hidden="true" />QR card</Button>
      </DialogTrigger>
      <DialogContent className="invitation-dialog max-h-[92dvh] overflow-y-auto">
        <DialogTitle>{photoSharing ? "Photo sharing" : "Invitation for " + household}</DialogTitle>
        <DialogDescription>
          {photoSharing ? "Print this card for guests to scan at the reception." : "Only share this code with this household. Anyone with it can view and change their replies."}
          {!wedding.published && " Publish your site before sharing."}
          {wedding.privacy === "password" && " Share the site password separately."}
        </DialogDescription>
        <article style={themeStyle(wedding.theme, wedding.accent, wedding.font_pair) as CSSProperties}
          className="invitation-print bg-w-bg p-3 text-center font-w-body text-w-fg">
          <div className="break-words border border-w-accent px-4 py-7">
            <p className="text-xs uppercase tracking-[0.25em] text-w-accent">{heading}</p>
            <h2 className="my-4 font-w-display text-4xl leading-tight">{wedding.partner_one} &amp; {wedding.partner_two}</h2>
            <p className="text-sm text-w-muted">{formatWeddingDate(wedding.wedding_date)}{wedding.location && " · " + wedding.location}</p>
            <p className="mt-6 font-w-display text-2xl">{household}</p>
            <p className="mx-auto mt-2 max-w-sm whitespace-pre-line text-sm">{body}</p>
            <a href={url} target="_blank" rel="noreferrer" className="mt-5 inline-block" aria-label={photoSharing ? "Open shared gallery" : "Open personal RSVP"}>
              <QRCodeSVG value={url} size={144} marginSize={4} level="M" />
              <span className="mt-1 block text-xs uppercase tracking-widest">{photoSharing ? "Scan to share photos" : "Scan to RSVP"}</span>
            </a>
          </div>
        </article>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => window.print()}><Printer aria-hidden="true" />Print or save PDF</Button>
          {open && typeof navigator.share === "function" && (
            <Button variant="outline" onClick={share}><Share2 aria-hidden="true" />Share link</Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
