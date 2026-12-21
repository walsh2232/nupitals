import { isValidSlug } from "@/lib/wedding-rules";

interface GuestEmail {
  subject: string;
  body: string;
  household: string;
  slug: string;
  token: string;
}

const privacyNote = "This link is personal to your household. Anyone with it can view and change your replies. Please do not share it.";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]!);
}

function lines(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

export function renderGuestEmail({ subject, body, household, slug, token }: GuestEmail, mode: "delivery" | "preview" = "delivery") {
  if (!subject.trim() || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(subject)) {
    throw new Error("Invalid email subject");
  }
  if (!isValidSlug(slug) || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(token)) {
    throw new Error("Invalid personal RSVP details");
  }

  const url = `https://nupitals.com/w/${slug}/rsvp?t=${token.toLowerCase()}`;
  const name = household.replace(/\r\n?/g, "\n");
  const message = body.replace(/\r\n?/g, "\n");
  const text = `Hello ${name},\n\n${message}\n\nRSVP: ${url}\n\n${privacyNote}`;
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:24px;background:#f6f5f2;color:#222;font-family:Arial,sans-serif;line-height:1.5;overflow-wrap:anywhere;word-wrap:break-word">
<main style="max-width:600px;margin:0 auto;padding:24px;background:#fff">
<p>Hello ${lines(name)},</p>
<p>${lines(message)}</p>
<p><a${mode === "preview" ? "" : ` href="${escapeHtml(url)}"`} style="color:#174a75">RSVP using your personal link</a></p>
<p style="font-size:14px;color:#444">${privacyNote}</p>
</main>
</body>
</html>`;
  return { subject, text, html };
}
