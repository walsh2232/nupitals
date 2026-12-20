import sharp from "sharp";

export async function preparePhoto(file: File) {
  const limit = 8 * 1024 * 1024;
  if (!file.size || file.size > limit) throw new Error("Invalid photo size");
  const bytes = Buffer.from(await file.arrayBuffer());
  const kind = file.type;
  const valid = (kind === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    || (kind === "image/png" && bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")))
    || (kind === "image/webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP");
  if (!valid) throw new Error("Unsupported photo format");

  // Decode and re-encode to discard embedded metadata, including GPS coordinates.
  const image = sharp(bytes, { limitInputPixels: 48_000_000, failOn: "warning" });
  const meta = await image.metadata();
  if (kind !== "image/" + meta.format || (meta.pages ?? 1) > 1) throw new Error("Use a still photo");
  const result = await image.rotate().resize(2560, 2560, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 86 }).toBuffer();
  if (result.length > limit) throw new Error("Photo too large");
  return result;
}
