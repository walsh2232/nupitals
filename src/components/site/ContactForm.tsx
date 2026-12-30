import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { sendContact } from "@/lib/public-site.functions";
import { usePublicSite } from "./site-context";

const style =
  "mt-1 w-full rounded-sm border border-w-border bg-w-bg px-3 py-2 text-w-fg focus-visible:outline-w-accent";
export function ContactForm() {
  const { site, password } = usePublicSite();
  const send = useServerFn(sendContact);
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const field = (name: string) => String(values.get(name) ?? "");
    setStatus("saving");
    try {
      const ok = await send({
        data: {
          slug: site.slug,
          password,
          firstName: field("firstName"),
          lastName: field("lastName"),
          email: field("email"),
          phone: field("phone"),
          address: field("address"),
        },
      });
      setStatus(ok ? "done" : "error");
    } catch {
      setStatus("error");
    }
  }
  if (status === "done")
    return (
      <p role="status">
        Thank you for sharing your details with {site.partnerOne} and {site.partnerTwo}.
      </p>
    );
  return (
    <form onSubmit={submit} className="grid gap-4">
      <p className="text-sm text-w-muted">
        Only the couple and their wedding managers can see these details. Invitations and RSVPs are
        handled separately.
      </p>
      <label>
        First name
        <input
          className={style}
          name="firstName"
          autoComplete="given-name"
          maxLength={100}
          required
        />
      </label>
      <label>
        Last name
        <input className={style} name="lastName" autoComplete="family-name" maxLength={100} />
      </label>
      <label>
        Email
        <input
          className={style}
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />
      </label>
      <label>
        Phone (optional)
        <input className={style} name="phone" type="tel" autoComplete="tel" maxLength={60} />
      </label>
      <label>
        Mailing address (optional)
        <textarea
          className={style}
          name="address"
          autoComplete="street-address"
          rows={4}
          maxLength={500}
        />
      </label>
      {status === "error" && (
        <p role="alert">Couldn’t save your details. Check the form or try again later.</p>
      )}
      <button
        className="rounded-full bg-w-accent px-5 py-3 text-w-accent-fg"
        disabled={status === "saving"}
      >
        {status === "saving" ? "Sharing…" : "Share my details"}
      </button>
    </form>
  );
}
