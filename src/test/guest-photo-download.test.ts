// @vitest-environment node
import { crc32 } from "node:zlib";
import sharp from "sharp";
import { beforeEach, expect, it, vi } from "vitest";
import { downloadGuestPhotos, PHOTO_BATCH_SIZE, PhotoSizeError } from "@/lib/guest-photo-download";
import { loadPublicSite } from "@/lib/public-site.server";

// Keep the real query builder and storage stream handling, with an in-memory transport.
const request = vi.hoisted(() => vi.fn<typeof fetch>());
vi.mock("@/integrations/supabase/browser", async () => {
  const { createClient } = await import("@supabase/supabase-js");
  return {
    supabase: createClient("http://127.0.0.1:54321", "fixture", {
      global: { fetch: request },
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
});
vi.mock("@/integrations/supabase/admin.server", async () => {
  const { supabase } = await import("@/integrations/supabase/browser");
  return { supabaseAdmin: supabase };
});

const wedding = "01234567-89ab-4cde-8fab-012345678901";
const posts = [
  { id: "a", photo_path: wedding + "/first.webp" },
  { id: "b", photo_path: wedding + "/second.webp" },
];
const progress = vi.fn();
const run = (ids = ["a", "b"]) =>
  downloadGuestPhotos(wedding, ids, new AbortController().signal, progress);
const image = async (color: string) =>
  new Uint8Array(
    await sharp({ create: { width: 2, height: 2, channels: 3, background: color } })
      .webp()
      .toBuffer(),
  );

beforeEach(() => {
  request.mockReset();
  progress.mockReset();
});

it("only requests approved guest images for visible Photos pages of published sites", async () => {
  const row = { id: wedding, slug: "sample", privacy: "public", guest_photos_open: false };
  const path = posts[0]!.photo_path;
  let visible = false;
  request.mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    const params = Object.fromEntries(url.searchParams);
    switch (url.pathname) {
      case "/rest/v1/weddings":
        expect(params["published"]).toBe("eq.true");
        return Response.json(params["slug"] === "eq.sample" ? [row] : []);
      case "/rest/v1/events":
        return Response.json([]);
      case "/rest/v1/site_pages":
        expect(params["visible"]).toBe("eq.true");
        return Response.json(visible ? [{ type: "photos", title: "Photos", content: {} }] : []);
      case "/rest/v1/guest_posts":
        expect(visible).toBe(true);
        expect(params).toMatchObject({
          status: "eq.approved",
          kind: "eq.photo",
          wedding_id: "eq." + wedding,
        });
        return Response.json([{ ...posts[0], kind: "photo", name: "Guest" }]);
      case "/storage/v1/object/sign/wedding-photos":
        expect(JSON.parse(String(init?.body)).paths).toEqual([path]);
        return Response.json([{ path, signedURL: "/preview" }]);
      default:
        throw new Error("Unexpected request");
    }
  });
  expect(await loadPublicSite("draft", undefined)).toEqual({ status: "not_found" });
  expect(request).toHaveBeenCalledTimes(1);
  expect(await loadPublicSite("sample", undefined)).toMatchObject({
    site: { guestPosts: { photos: [] } },
  });
  visible = true;
  expect(await loadPublicSite("sample", undefined)).toMatchObject({
    site: { guestPosts: { photos: [{ id: "a", photoUrl: expect.stringMatching(/preview$/) }] } },
  });
});

it("reads the selected approved objects privately and packages intact WebP files in selection order", async () => {
  const images = [await image("blue"), await image("green")];
  request
    .mockResolvedValueOnce(Response.json(true))
    .mockResolvedValueOnce(Response.json([...posts].reverse()))
    .mockResolvedValueOnce(new Response(images[0]))
    .mockResolvedValueOnce(new Response(images[1]))
    .mockResolvedValueOnce(Response.json(posts));
  const { file, name } = await run();
  expect(name).toBe("guest-photos.zip");
  expect(file.type).toBe("application/zip");
  expect(progress.mock.calls).toEqual([[1], [2]]);
  const calls = request.mock.calls.map(([url]) => new URL(String(url)));
  expect(calls[0]?.pathname).toBe("/rest/v1/rpc/is_wedding_member");
  expect(JSON.parse(String(request.mock.calls[0]?.[1]?.body))).toEqual({ _wedding_id: wedding });
  expect(Object.fromEntries(calls[1]!.searchParams)).toEqual({
    select: "id,photo_path",
    wedding_id: "eq." + wedding,
    kind: "eq.photo",
    status: "eq.approved",
    id: "in.(a,b)",
  });
  expect(calls[4]).toEqual(calls[1]);
  const zip = Buffer.from(await file.arrayBuffer());
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  expect(zip.readUInt16LE(end + 10)).toBe(2);
  let entry = zip.readUInt32LE(end + 16);
  expect(entry + zip.readUInt32LE(end + 12)).toBe(end);
  for (const [i, bytes] of images.entries()) {
    expect(calls[2 + i]?.pathname).toBe(
      "/storage/v1/object/wedding-photos/" + posts[i]!.photo_path,
    );
    expect(zip.readUInt32LE(entry)).toBe(0x02014b50);
    const local = zip.readUInt32LE(entry + 42);
    const filenameLength = zip.readUInt16LE(entry + 28);
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    expect(zip.readUInt32LE(local + 14)).toBe(crc32(bytes));
    expect(zip.readUInt32LE(entry + 16)).toBe(crc32(bytes));
    expect(zip.readUInt32LE(entry + 20)).toBe(bytes.length);
    const start = local + 30 + filenameLength;
    expect(zip.toString("ascii", local + 30, start)).toBe(`photo-0${i + 1}.webp`);
    expect(zip.subarray(start, start + bytes.length)).toEqual(Buffer.from(bytes));
    entry += 46 + filenameLength;
  }
  expect(entry).toBe(end);
});

it("returns a single WebP without an archive", async () => {
  const bytes = await image("white");
  request
    .mockResolvedValueOnce(Response.json(true))
    .mockResolvedValueOnce(Response.json([posts[0]]))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(Response.json([posts[0]]));
  const { file, name } = await run(["a"]);
  expect(name).toBe("guest-photo.webp");
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytes);
});

it("rejects empty, repeated and over-limit selections before any request", async () => {
  for (const ids of [
    [],
    ["a", "a"],
    Array.from({ length: PHOTO_BATCH_SIZE + 1 }, (_, i) => String(i)),
  ]) {
    await expect(run(ids)).rejects.toThrow();
  }
  expect(request).not.toHaveBeenCalled();
});

it("stops before reading posts for anonymous or non-member callers", async () => {
  for (const result of [
    Response.json({ message: "denied" }, { status: 401 }),
    Response.json(false),
  ]) {
    request.mockResolvedValueOnce(result);
    await expect(run()).rejects.toThrow("membership");
  }
  expect(request).toHaveBeenCalledTimes(2);
});

it("never fetches objects for missing approvals, foreign paths or nested paths", async () => {
  for (const rows of [
    [],
    [{ id: "a", photo_path: "other/a.webp" }],
    [{ id: "a", photo_path: wedding + "/../a.webp" }],
  ]) {
    request.mockResolvedValueOnce(Response.json(true)).mockResolvedValueOnce(Response.json(rows));
    await expect(run(["a"])).rejects.toThrow();
  }
  expect(request).toHaveBeenCalledTimes(6);
});

it("discards a batch if a partner hides a post during download", async () => {
  request
    .mockResolvedValueOnce(Response.json(true))
    .mockResolvedValueOnce(Response.json(posts))
    .mockResolvedValueOnce(new Response(await image("blue")))
    .mockResolvedValueOnce(new Response(await image("red")))
    .mockResolvedValueOnce(Response.json([posts[0]]));
  await expect(run()).rejects.toThrow("unavailable");
});

it("fails the whole download on storage denial, a truncated image or an oversized stream", async () => {
  const bytes = await image("red");
  for (const response of [
    Response.json({ message: "denied" }, { status: 403 }),
    new Response(bytes.slice(0, -1)),
    new Response(new Uint8Array(8 * 1024 * 1024 + 1)),
  ]) {
    request
      .mockResolvedValueOnce(Response.json(true))
      .mockResolvedValueOnce(Response.json(posts))
      .mockResolvedValueOnce(response);
    await expect(run()).rejects.toThrow();
  }
  expect(progress).not.toHaveBeenCalled();
});

it("stops when the combined image size exceeds the batch cap", async () => {
  const bytes = new Uint8Array(8 * 1024 * 1024);
  bytes.set(await image("blue"));
  new DataView(bytes.buffer).setUint32(4, bytes.length - 8, true);
  const rows = ["a", "b", "c", "d"].map((id) => ({ id, photo_path: wedding + "/" + id + ".webp" }));
  request
    .mockResolvedValueOnce(Response.json(true))
    .mockResolvedValueOnce(Response.json(rows))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(new Response(bytes))
    .mockResolvedValueOnce(new Response(await image("red")));
  await expect(run(rows.map((row) => row.id))).rejects.toBeInstanceOf(PhotoSizeError);
  expect(progress).toHaveBeenCalledTimes(3);
});
