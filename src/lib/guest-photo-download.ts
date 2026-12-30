import { supabase } from "@/integrations/supabase/browser";
import { isWeddingPhotoPath } from "./wedding-rules";

export const PHOTO_BATCH_SIZE = 12;
export const PHOTO_BATCH_MIB = 24;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

export function isGuestPhotoPath(weddingId: string, path: string | null): path is string {
  return (
    !!path &&
    isWeddingPhotoPath(weddingId, path) &&
    /^[a-zA-Z0-9_-]+\.webp$/.test(path.slice(weddingId.length + 1))
  );
}

async function approvedPaths(weddingId: string, ids: string[], signal: AbortSignal) {
  const { data, error } = await supabase
    .from("guest_posts")
    .select("id,photo_path")
    .eq("wedding_id", weddingId)
    .eq("kind", "photo")
    .eq("status", "approved")
    .in("id", ids)
    .abortSignal(signal);
  if (error || data.length !== ids.length) throw new Error("Selection unavailable");
  return ids.map((id) => {
    const path = data.find((row) => row.id === id)?.photo_path;
    if (!path || !isGuestPhotoPath(weddingId, path)) throw new Error("Invalid photo path");
    return path;
  });
}

// WebP is already compressed. Write only ZIP's stored format, with generated ASCII names.
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value;
});

function photoZip(photos: { file: Blob; crc: number }[]) {
  const files: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;

  for (const [index, photo] of photos.entries()) {
    const name = new TextEncoder().encode(`photo-${String(index + 1).padStart(2, "0")}.webp`);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(12, 33, true); // DOS date, 1980-01-01
    header.setUint32(14, photo.crc, true);
    header.setUint32(18, photo.file.size, true);
    header.setUint32(22, photo.file.size, true);
    header.setUint16(26, name.length, true);
    files.push(header, name, photo.file);

    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer).set(new Uint8Array(header.buffer, 4), 6);
    entry.setUint32(42, offset, true);
    directory.push(entry, name);
    directorySize += entry.byteLength + name.length;
    offset += header.byteLength + name.length + photo.file.size;
  }

  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, photos.length, true);
  end.setUint16(10, photos.length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], { type: "application/zip" });
}

export class PhotoSizeError extends Error {}

/** Read one private object at a time. Never reuse a preview URL for a download. */
export async function downloadGuestPhotos(
  weddingId: string,
  ids: string[],
  signal: AbortSignal,
  onProgress: (completed: number) => void,
) {
  if (!ids.length || ids.length > PHOTO_BATCH_SIZE || new Set(ids).size !== ids.length) {
    throw new Error("Invalid selection");
  }
  const { data: member, error } = await supabase
    .rpc("is_wedding_member", { _wedding_id: weddingId })
    .abortSignal(signal);
  if (error || !member) throw new Error("Wedding membership required");

  const paths = await approvedPaths(weddingId, ids, signal);
  const photos = [];
  const buffer = new Uint8Array(MAX_PHOTO_BYTES);
  let remaining = PHOTO_BATCH_MIB * 1024 * 1024;
  for (const path of paths) {
    signal.throwIfAborted();
    const { data: stream, error } = await supabase.storage
      .from("wedding-photos")
      .download(path, {}, { signal, cache: "no-store" })
      .asStream();
    if (error || !stream) throw new Error("Photo unavailable");

    const reader = stream.getReader();
    let length = 0;
    let crc = 0xffffffff;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > buffer.length || value.byteLength > remaining) {
        await reader.cancel();
        throw new PhotoSizeError();
      }
      buffer.set(value, length);
      length += value.byteLength;
      remaining -= value.byteLength;
      for (let i = 0; i < value.byteLength; i++) {
        crc = (crc >>> 8) ^ crcTable[(crc ^ value[i]) & 255]!;
      }
    }
    const bytes = buffer.subarray(0, length);
    if (
      length < 12 ||
      String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF" ||
      String.fromCharCode(...bytes.subarray(8, 12)) !== "WEBP" ||
      new DataView(buffer.buffer).getUint32(4, true) + 8 !== length
    ) {
      throw new Error("Incomplete photo");
    }
    photos.push({ file: new Blob([bytes], { type: "image/webp" }), crc: crc ^ 0xffffffff });
    onProgress(photos.length);
  }

  // A partner may have hidden, replaced or deleted a photo during the transfer.
  const current = await approvedPaths(weddingId, ids, signal);
  if (current.some((path, index) => path !== paths[index])) throw new Error("Selection changed");
  signal.throwIfAborted();
  if (photos.length === 1) return { name: "guest-photo.webp", file: photos[0]!.file };
  return { name: "guest-photos.zip", file: photoZip(photos) };
}
