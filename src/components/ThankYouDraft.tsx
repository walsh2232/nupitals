import { useState } from "react";
import { toast } from "sonner";
import { useWedding } from "@/hooks/use-wedding";
import { supabase } from "@/integrations/supabase/browser";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from "./ui/dialog";
import { Textarea } from "./ui/textarea";

export function ThankYouDraft({
  gift,
  onSave,
}: {
  gift: Tables<"gifts">;
  onSave: () => Promise<void>;
}) {
  const wedding = useWedding();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const subject =
    gift.kind === "fund"
      ? "your generous contribution to " + gift.title
      : gift.title
        ? "the " + gift.title
        : "your thoughtful gift";
  const template = [
    "Dear " + gift.giver_name + ",",
    "Thank you so much for " +
      subject +
      ". We’re so grateful for your kindness as we start this chapter together.",
    "With love,\n" + wedding.partner_one + " & " + wedding.partner_two,
  ].join("\n\n");
  async function save() {
    setBusy(true);
    const { error } = await supabase
      .from("gifts")
      .update({ thank_you_draft: draft.trim() })
      .eq("id", gift.id)
      .eq("wedding_id", wedding.id)
      .select("id")
      .single();
    setBusy(false);
    if (error) {
      toast.error("Couldn’t save your note.");
      return;
    }
    await onSave();
    setOpen(false);
    toast.success("Draft saved");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft);
      toast.success("Note copied");
    } catch {
      toast.error("Select your note and copy it manually.");
    }
  }
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (v) setDraft(gift.thank_you_draft || template);
        setOpen(v);
      }}
    >
      <DialogTrigger asChild>
        <Button className="my-1" variant="outline" size="sm">
          {gift.thank_you_draft ? "Edit thank-you" : "Draft thank-you"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Thank {gift.giver_name}</DialogTitle>
        <DialogDescription>
          Personalise your note, then copy it to your card or message. Mark it sent after you’ve
          shared it.
        </DialogDescription>
        <Textarea
          aria-label="Thank-you note"
          rows={10}
          maxLength={4000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setDraft(template)}>
            Reset text
          </Button>
          <Button variant="outline" disabled={!draft.trim()} onClick={() => void copy()}>
            Copy
          </Button>
          <Button disabled={!draft.trim() || busy} onClick={() => void save()}>
            Save draft
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
