import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import {
  GuestbookList,
  GuestPhotoGrid,
  GuestPostForm,
  SongList,
} from "@/components/site/GuestPosts";
import { SiteContext } from "@/components/site/site-context";
import type { GuestPost, SiteData } from "@/lib/site-types";
import { guestPostSummary, songsCsv } from "@/lib/wedding-rules";

const post = vi.fn();
const share = vi.fn();
vi.mock("@/lib/public-site.functions", () => ({ postToSite: "post", sharePhoto: "share" }));
vi.mock("@tanstack/react-start", () => ({
  useServerFn: (fn: string) => (fn === "post" ? post : share),
}));

const refresh = vi.fn(async () => undefined);
const show = (kind: "note" | "song" | "photo") =>
  render(
    <SiteContext.Provider value={{ site: {} as SiteData, password: "secret", refresh }}>
      <GuestPostForm slug="ana-ben" kind={kind} />
    </SiteContext.Provider>,
  );
const entry = (over: Partial<GuestPost>): GuestPost => ({
  id: "1",
  name: "Maya",
  body: "So happy for you",
  artist: "",
  photoUrl: null,
  createdAt: "2027-03-04T10:00:00Z",
  ...over,
});

beforeEach(() => {
  post.mockReset();
  share.mockReset();
  refresh.mockClear();
});

it("sends a guestbook note with the site password and says it awaits approval", async () => {
  post.mockResolvedValue({ ok: true, status: "pending" });
  show("note");
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Maya" } });
  fireEvent.change(screen.getByLabelText("Your message"), {
    target: { value: "Congratulations!" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign the guestbook" }));
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent("once the couple has seen it"),
  );
  expect(post).toHaveBeenCalledWith({
    data: {
      slug: "ana-ben",
      kind: "note",
      name: "Maya",
      body: "Congratulations!",
      artist: "",
      password: "secret",
    },
  });
  expect(refresh).not.toHaveBeenCalled();
});

it("reloads the page when a song request is shown straight away", async () => {
  post.mockResolvedValue({ ok: true, status: "approved" });
  show("song");
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Leo" } });
  fireEvent.change(screen.getByLabelText("Song"), { target: { value: "September" } });
  fireEvent.change(screen.getByLabelText("Artist (optional)"), {
    target: { value: "Earth, Wind & Fire" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Request a song" }));
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(post.mock.calls[0]?.[0].data).toMatchObject({
    kind: "song",
    body: "September",
    artist: "Earth, Wind & Fire",
  });
});

it("shows the server's reason when a post is refused", async () => {
  post.mockResolvedValue({ ok: false, error: "The couple isn't accepting these at the moment." });
  show("note");
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Maya" } });
  fireEvent.change(screen.getByLabelText("Your message"), { target: { value: "Hi" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign the guestbook" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("isn't accepting");
});

it("asks for a photo before sending and uploads it as form data", async () => {
  share.mockResolvedValue({ ok: true, status: "pending" });
  show("photo");
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Maya" } });
  fireEvent.click(screen.getByRole("button", { name: "Share a photo" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Choose a photo");
  expect(share).not.toHaveBeenCalled();
  const file = new File(["x"], "us.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText(/^Photo/), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Share a photo" }));
  await waitFor(() => expect(share).toHaveBeenCalled());
  const form = share.mock.calls[0]?.[0].data as FormData;
  expect(form.get("slug")).toBe("ana-ben");
  expect(form.get("password")).toBe("secret");
  expect(form.get("photo")).toBeInstanceOf(File);
});

it("renders approved notes, songs and photos", () => {
  render(
    <>
      <GuestbookList notes={[entry({})]} />
      <SongList
        songs={[entry({ id: "2", body: "September", artist: "Earth, Wind & Fire", name: "Leo" })]}
      />
      <GuestPhotoGrid
        photos={[entry({ id: "3", body: "First dance", photoUrl: "https://x.test/p.webp" })]}
      />
    </>,
  );
  expect(screen.getByText("So happy for you")).toBeInTheDocument();
  expect(screen.getByText(/Maya · March 4, 2027/)).toBeInTheDocument();
  expect(screen.getByText("Requested by Leo")).toBeInTheDocument();
  expect(screen.getByAltText("First dance")).toHaveAttribute("src", "https://x.test/p.webp");
});

it("summarises posts and builds a DJ list that merges repeats and skips hidden requests", () => {
  const posts = [
    {
      kind: "song",
      status: "approved",
      body: "September",
      artist: "Earth, Wind & Fire",
      name: "Leo",
    },
    {
      kind: "song",
      status: "pending",
      body: " september ",
      artist: "earth, wind & fire",
      name: "Maya",
    },
    { kind: "song", status: "hidden", body: "Rude song", artist: "", name: "X" },
    { kind: "song", status: "approved", body: "=cmd()", artist: "", name: "Y" },
    { kind: "note", status: "pending", body: "Hi", artist: "", name: "Z" },
    { kind: "photo", status: "approved", body: "", artist: "", name: "Z" },
  ];
  expect(guestPostSummary(posts)).toEqual({ pending: 2, notes: 1, songs: 3, photos: 1 });
  const csv = songsCsv(posts);
  expect(csv.split("\r\n")[1]).toBe('September,"Earth, Wind & Fire",2,Leo; Maya');
  expect(csv).not.toContain("Rude song");
  expect(csv).toContain("'=cmd()");
});
