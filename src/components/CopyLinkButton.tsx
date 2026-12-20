import { useRef, useState, type ComponentProps } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type Props = Pick<ComponentProps<typeof Button>, "children" | "variant" | "size" | "aria-label"> & {
  path: string;
  successMessage: string;
};

export function CopyLinkButton({ path, successMessage, ...buttonProps }: Props) {
  const [manualLink, setManualLink] = useState<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  async function copy() {
    const link = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(link);
      toast.success(successMessage);
    } catch {
      setManualLink(link);
    }
  }

  return (
    <>
      <Button {...buttonProps} ref={trigger} type="button" onClick={copy} />
      <Dialog open={manualLink !== null} onOpenChange={(open) => { if (!open) setManualLink(null); }}>
        <DialogContent onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus();
        }}>
          <DialogHeader>
            <DialogTitle>Copy link manually</DialogTitle>
            <DialogDescription>
              Your browser couldn’t copy the link. Select it below and use your device’s copy command.
            </DialogDescription>
          </DialogHeader>
          <Input aria-label="Link to copy" value={manualLink ?? ""} readOnly onFocus={(event) => event.currentTarget.select()} />
        </DialogContent>
      </Dialog>
    </>
  );
}
