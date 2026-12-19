import { storePhoto } from "./photos.functions";
import { supabase } from "@/integrations/supabase/browser";

const BUCKET = "wedding-photos";

/** Uploads a photo into the wedding's own folder and returns its stored path. */
export async function uploadPhoto(weddingId: string, file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new Error("Photo too large");
  const data = new FormData();
  data.set("weddingId", weddingId);
  data.set("photo", file);
  return storePhoto({ data });
}

/** Temporary viewing links for stored photos, keyed by path. */
export async function signPhotoPaths(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))];
  if (unique.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(unique, 60 * 60 * 6);
  if (error) throw new Error(error.message);
  const out: Record<string, string> = {};
  for (const row of data) if (row.path && row.signedUrl) out[row.path] = row.signedUrl;
  return out;
}
