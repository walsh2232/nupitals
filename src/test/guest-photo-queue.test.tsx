import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { toast } from "sonner";
import { beforeEach, expect, it, vi } from "vitest";
import { GuestPhotoQueue } from "@/components/GuestPhotoQueue";
import { downloadFile } from "@/hooks/use-wedding-data";
import { downloadGuestPhotos, PHOTO_BATCH_SIZE } from "@/lib/guest-photo-download";
import { signPhotoPaths } from "@/lib/photos";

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
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("@/hooks/use-wedding-data", () => ({ downloadFile: vi.fn() }));
vi.mock("@/lib/guest-photo-download", { spy: true });
vi.mock("@/lib/photos", () => ({
  signPhotoPaths: vi.fn(async (paths: string[]) =>
    Object.fromEntries(paths.map((path) => [path, "/preview/" + path])),
  ),
}));

const refresh = vi.fn(async () => undefined);
const photo = (id: string, status: string) => ({
  id,
  status,
  kind: "photo",
  name: id,
  body: "Caption " + id,
  artist: "",
  photo_path: "w/" + id + ".webp",
  wedding_id: "w",
  created_at: "2026-01-10T08:00:00Z",
});
const show = (photos: ReturnType<typeof photo>[], published = true) => {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <GuestPhotoQueue weddingId="w" photos={photos} published={published} refresh={refresh} />
    </QueryClientProvider>,
  );
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  request.mockReset();
});

it("only signs the current page and clears selection across filters, searches and pages", async () => {
  const pending = Array.from({ length: PHOTO_BATCH_SIZE + 1 }, (_, i) =>
    photo(String(i), "pending"),
  );
  show([...pending, photo("Eve", "hidden"), photo("Leo", "approved")]);
  expect(await screen.findByAltText("Caption 0")).toHaveAttribute("src", "/preview/w/0.webp");
  expect(signPhotoPaths).toHaveBeenCalledWith(
    pending.slice(0, PHOTO_BATCH_SIZE).map((p) => p.photo_path),
  );
  click("Select page");
  expect(screen.getByRole("status")).toHaveTextContent(`${PHOTO_BATCH_SIZE} selected`);
  expect(screen.queryByText(/Download/)).not.toBeInTheDocument();
  click("Next");
  expect(screen.getByRole("status")).toHaveTextContent("0 selected");
  click("Select page");
  click("Hidden (1)");
  expect(screen.getByRole("status")).toHaveTextContent("0 selected");
  expect(screen.getByText("Caption Eve")).toBeInTheDocument();
  click("Select page");
  expect(screen.queryByText(/Download/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "caption LEO" } });
  expect(screen.getByText(/No photos match/)).toBeInTheDocument();
  click("Approved (1)");
  expect(screen.getByRole("status")).toHaveTextContent("0 selected");
  expect(await screen.findByAltText("Caption Leo")).toBeInTheDocument();
});

it("scopes bulk approval to reviewed pending IDs and reports concurrent changes", async () => {
  request.mockResolvedValueOnce(Response.json([{ id: "Ada", photo_path: "w/Ada.webp" }]));
  show([photo("Ada", "pending"), photo("Ben", "pending"), photo("Kai", "hidden")]);
  click("Select page");
  click("Approve selected");
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  const [url, options] = request.mock.calls[0]!;
  expect(options?.method).toBe("PATCH");
  expect(JSON.parse(String(options?.body))).toEqual({ status: "approved" });
  expect(Object.fromEntries(new URL(String(url)).searchParams)).toMatchObject({
    wedding_id: "eq.w",
    kind: "eq.photo",
    status: "eq.pending",
    id: "in.(Ada,Ben)",
  });
  expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("1 of 2"));
  expect(toast.success).not.toHaveBeenCalled();
});

it("only hides the selected approved photos and retains the selection on denial", async () => {
  request.mockResolvedValueOnce(Response.json({ message: "denied" }, { status: 403 }));
  show([photo("Ada", "approved"), photo("Ben", "approved")]);
  fireEvent.click(screen.getByRole("checkbox", { name: "Select photo from Ben" }));
  click("Hide selected");
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  const [url, options] = request.mock.calls[0]!;
  expect(JSON.parse(String(options?.body))).toEqual({ status: "hidden" });
  expect(Object.fromEntries(new URL(String(url)).searchParams)).toMatchObject({
    wedding_id: "eq.w",
    kind: "eq.photo",
    status: "eq.approved",
    id: "in.(Ben)",
  });
  expect(toast.error).toHaveBeenCalledOnce();
  expect(screen.getByRole("status")).toHaveTextContent("1 selected");
});

it("saves only selected approved photos privately even while the site is unpublished", async () => {
  const file = new Blob(["fixture"]);
  vi.mocked(downloadGuestPhotos).mockResolvedValueOnce({ file, name: "guest-photos.zip" });
  show([photo("Amy", "approved"), photo("Bo", "approved"), photo("Xu", "hidden")], false);
  expect(screen.getByText(/when your website is published/)).toBeInTheDocument();
  click("Select page");
  click("Download ZIP");
  await waitFor(() => expect(downloadFile).toHaveBeenCalledWith("guest-photos.zip", file));
  expect(downloadGuestPhotos).toHaveBeenCalledWith(
    "w",
    ["Amy", "Bo"],
    expect.anything(),
    expect.any(Function),
  );
  expect(request).not.toHaveBeenCalled();
});

it("cancels transfers when leaving the dashboard", async () => {
  vi.mocked(downloadGuestPhotos).mockImplementationOnce(async (_wedding, _ids, signal) => {
    await new Promise((resolve) => signal.addEventListener("abort", resolve));
    throw new Error("aborted");
  });
  const view = show([photo("Amy", "approved")]);
  click("Select page");
  click("Download photo");
  expect(screen.getByText("Cancel download")).toBeInTheDocument();
  view.unmount();
  expect(vi.mocked(downloadGuestPhotos).mock.calls[0]![2].aborted).toBe(true);
  expect(downloadFile).not.toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
});
