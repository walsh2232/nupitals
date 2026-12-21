import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { GoogleButton } from "@/components/GoogleButton";

const mocks = vi.hoisted(() => ({ start: vi.fn(), error: vi.fn() }));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: { auth: { signInWithOAuth: mocks.start } } }));
vi.mock("@/integrations/supabase/config", () => ({ publicConfig: () => ({ url: "https://auth.example", key: "public" }) }));
vi.mock("sonner", () => ({ toast: { error: mocks.error } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

function mount(google: unknown, flag = "auto") {
  vi.stubEnv("VITE_GOOGLE_OAUTH_ENABLED", flag);
  const settings = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ external: { google } }) });
  vi.stubGlobal("fetch", settings);
  render(<GoogleButton />);
  return settings;
}

it("honors an explicit opt-out without fetching settings", () => {
  expect(mount(true, "false")).not.toHaveBeenCalled();
  expect(screen.queryByRole("button")).toBeNull();
});

it.each([false, "true", null])("requires confirmed availability for %s", async value => {
  const settings = mount(value, "true");
  await waitFor(() => expect(settings).toHaveBeenCalledOnce());
  expect(screen.queryByRole("button")).toBeNull();
});

it("uses the shared login route and lets the user retry a failed redirect", async () => {
  mocks.start.mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce({ data: { url: "https://accounts.google.com" } });
  const settings = mount(true);
  const button = await screen.findByRole("button", { name: "Continue with Google" });
  expect(String(settings.mock.calls[0]?.[0])).toBe("https://auth.example/auth/v1/settings");
  fireEvent.click(button);
  await waitFor(() => expect(mocks.error).toHaveBeenCalledOnce());
  expect(button).toBeEnabled();
  fireEvent.click(button);
  expect(mocks.start).toHaveBeenLastCalledWith({ provider: "google", options: { redirectTo: window.location.origin + "/auth" } });
  expect(button).toBeDisabled();
});
