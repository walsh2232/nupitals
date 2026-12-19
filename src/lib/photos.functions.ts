import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/session";
import { preparePhoto } from "./photo-content.server";

export const storePhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    if (!(input instanceof FormData)) throw new Error("Photo required");
    const weddingId = z.string().uuid().parse(input.get("weddingId"));
    const file = input.get("photo");
    if (!(file instanceof File)) throw new Error("Photo required");
    return { weddingId, file };
  })
  .handler(async ({ context, data }) => {
    const { data: member, error } = await context.supabase.rpc("is_wedding_member", { _wedding_id: data.weddingId });
    if (error || !member) throw new Error("Wedding membership required");
    const bytes = await preparePhoto(data.file);
    const path = data.weddingId + "/" + crypto.randomUUID() + ".webp";
    const { supabaseAdmin } = await import("@/integrations/supabase/admin.server");
    const result = await supabaseAdmin.storage.from("wedding-photos").upload(path, bytes, { contentType: "image/webp" });
    if (result.error) throw new Error("Upload failed");
    return path;
  });
