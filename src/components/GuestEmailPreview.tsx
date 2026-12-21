import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { renderGuestEmail } from "@/lib/guest-email";

type Props = Parameters<typeof renderGuestEmail>[0];

function Preview({ message }: { message: Props }) {
  let email: ReturnType<typeof renderGuestEmail>;
  try {
    email = renderGuestEmail(message, "preview");
  } catch {
    return <p role="alert">This email cannot be previewed because its subject or personal RSVP details are invalid.</p>;
  }
  const srcDoc = email.html.replace(
    "<head>",
    `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'">`,
  );
  return (
    <>
      <p className="[overflow-wrap:anywhere] text-sm"><strong>Subject:</strong> {email.subject}</p>
      <iframe
        title="Email visual preview"
        aria-hidden="true"
        tabIndex={-1}
        sandbox=""
        srcDoc={srcDoc}
        className="h-80 w-full rounded border bg-white"
      />
      <details open>
        <summary className="cursor-pointer text-sm">Plain-text version</summary>
        <pre className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm font-sans">{email.text}</pre>
      </details>
    </>
  );
}

export function GuestEmailPreview(message: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" aria-label={`Preview email for ${message.household}`}>Preview email</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto">
        <DialogTitle className="[overflow-wrap:anywhere]">Email preview for {message.household}</DialogTitle>
        <DialogDescription>This email-format preview is for one household. No email will be sent. Copy message uses the existing copy format.</DialogDescription>
        {open && <Preview message={message} />}
      </DialogContent>
    </Dialog>
  );
}
