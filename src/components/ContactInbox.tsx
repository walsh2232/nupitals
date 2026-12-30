import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useWedding } from "@/hooks/use-wedding";
import { contactsQuery, downloadCsv, guestDataQuery, pagesQuery } from "@/hooks/use-wedding-data";
import { supabase } from "@/integrations/supabase/browser";
import { toCsv } from "@/lib/wedding-rules";
import { Button } from "./ui/button";
import { Switch } from "./ui/switch";
import { ConfirmDelete } from "./ConfirmDelete";
import { CopyLinkButton } from "./CopyLinkButton";

export function ContactInbox() {
  const wedding = useWedding();
  const client = useQueryClient();
  const { data: pages } = useSuspenseQuery(pagesQuery(wedding.id));
  const { data: contacts } = useSuspenseQuery(contactsQuery(wedding.id));
  const enabled = pages.some((p) => p.type === "contact" && p.visible);
  async function toggle(visible: boolean) {
    const { error } = await supabase
      .from("site_pages")
      .update({ visible })
      .eq("wedding_id", wedding.id)
      .eq("type", "contact")
      .select("id")
      .single();
    if (error) toast.error("Couldn’t update your form.");
    else await client.invalidateQueries({ queryKey: pagesQuery(wedding.id).queryKey });
  }
  async function review(entry: string, action: "import" | "delete") {
    const { error } =
      action === "import"
        ? await supabase.rpc("import_contact", { entry })
        : await supabase.from("contact_submissions").delete().eq("id", entry);
    if (error)
      toast.error(
        error.message.includes("email_exists")
          ? "A guest already has this email address."
          : "Couldn’t update this contact.",
      );
    else if (action === "import") toast.success("Added to the guest list");
    await Promise.all(
      [contactsQuery(wedding.id).queryKey, guestDataQuery(wedding.id).queryKey].map((queryKey) =>
        client.invalidateQueries({ queryKey }),
      ),
    );
  }
  function download() {
    downloadCsv(
      "contacts.csv",
      toCsv([
        ["First name", "Last name", "Email", "Phone", "Address", "Imported"],
        ...contacts.map((c) => [
          c.first_name,
          c.last_name,
          c.email,
          c.phone,
          c.mailing_address,
          c.imported_at,
        ]),
      ]),
    );
  }
  return (
    <details className="mt-6 rounded-lg border bg-card p-4">
      <summary className="cursor-pointer font-medium">
        Collect contact details · {contacts.length} submissions
      </summary>
      <p className="my-3 text-sm text-muted-foreground">
        Share a private form with guests. Adding a submission creates a new household using the name
        and email. Phone and postal details stay here for export.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          <Switch checked={enabled} onCheckedChange={(v) => void toggle(v)} /> Open form by link
        </label>
        {enabled &&
          (wedding.published ? (
            <CopyLinkButton
              size="sm"
              path={"/w/" + wedding.slug + "/contact"}
              successMessage="Contact form link copied"
            >
              Copy form link
            </CopyLinkButton>
          ) : (
            <p>Publish your site to share the form.</p>
          ))}
        {!!contacts.length && (
          <Button variant="outline" size="sm" onClick={download}>
            Export addresses
          </Button>
        )}
      </div>
      <ul className="mt-4 divide-y">
        {contacts.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-auto break-words">
              <p>
                {c.first_name} {c.last_name}
              </p>
              <p className="text-sm">
                {c.email} {c.phone}
              </p>
              <p className="whitespace-pre-line text-sm text-muted-foreground">
                {c.mailing_address}
              </p>
            </div>
            {c.imported_at ? (
              <span>Imported</span>
            ) : (
              <Button variant="outline" size="sm" onClick={() => void review(c.id, "import")}>
                Add to guests
              </Button>
            )}
            <ConfirmDelete
              title="Delete this submission?"
              description="This removes the address and phone from your submissions. Imported guests stay on your list."
              onConfirm={() => void review(c.id, "delete")}
            >
              <Button size="sm" variant="ghost">
                Delete
              </Button>
            </ConfirmDelete>
          </li>
        ))}
      </ul>
    </details>
  );
}
