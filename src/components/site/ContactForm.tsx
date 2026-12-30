import { useLanguage } from "./language";
import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { sendContact } from "@/lib/public-site.functions";
import { usePublicSite } from "./site-context";

const style =
  "mt-1 w-full rounded-sm border border-w-border bg-w-bg px-3 py-2 text-w-fg focus-visible:outline-w-accent";
export function ContactForm() {
  const { t } = useLanguage();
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
        {t("Thank you for sharing your details with", "Gracias por compartir tus datos con")}{" "}
        {site.partnerOne} {t("and", "y")} {site.partnerTwo}.
      </p>
    );
  return (
    <form onSubmit={submit} className="grid gap-4">
      <p className="text-sm text-w-muted">
        {t(
          "Only the couple and their wedding managers can see these details. Invitations and RSVPs are handled separately.",
          "Solo la pareja y sus organizadores pueden ver tus datos. Las invitaciones y confirmaciones se gestionan por separado.",
        )}
      </p>
      <label>
        {t("First name", "Nombre")}
        <input
          className={style}
          name="firstName"
          autoComplete="given-name"
          maxLength={100}
          required
        />
      </label>
      <label>
        {t("Last name", "Apellido")}
        <input className={style} name="lastName" autoComplete="family-name" maxLength={100} />
      </label>
      <label>
        {t("Email", "Correo electrónico")}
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
        {t("Phone (optional)", "Teléfono (opcional)")}
        <input className={style} name="phone" type="tel" autoComplete="tel" maxLength={60} />
      </label>
      <label>
        {t("Mailing address (optional)", "Dirección postal (opcional)")}
        <textarea
          className={style}
          name="address"
          autoComplete="street-address"
          rows={4}
          maxLength={500}
        />
      </label>
      {status === "error" && (
        <p role="alert">
          {t(
            "Couldn’t save your details. Check the form or try again later.",
            "No se pudieron guardar tus datos. Revisa el formulario o inténtalo más tarde.",
          )}
        </p>
      )}
      <button
        className="rounded-full bg-w-accent px-5 py-3 text-w-accent-fg"
        disabled={status === "saving"}
      >
        {status === "saving"
          ? t("Sharing…", "Enviando…")
          : t("Share my details", "Compartir mis datos")}
      </button>
    </form>
  );
}
