// @vitest-environment node
import { expect, it } from "vitest";
import sharp from "sharp";
import { preparePhoto } from "@/lib/photo-content.server";

it("checks image contents, bounds dimensions and removes metadata", async () => {
  const source = await sharp({ create: { width: 2800, height: 1400, channels: 3, background: "white" } })
    .withMetadata().jpeg().toBuffer();
  const file = new File([new Uint8Array(source)], "test.jpg", { type: "image/jpeg" });
  const meta = await sharp(await preparePhoto(file)).metadata();
  expect(meta).toMatchObject({ width: 2560, height: 1280, format: "webp" });
  expect(meta.exif).toBeUndefined();
});

it("rejects disguised, corrupt and oversized files", async () => {
  for (const data of ["<svg/>", new Uint8Array([255,216,255]), new Uint8Array(8388609)]) {
    await expect(preparePhoto(new File([data], "image.jpg", { type: "image/jpeg" }))).rejects.toThrow();
  }
});
