import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  getSession: vi.fn(),
  updateUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  signInWithPassword: vi.fn(),
  resend: vi.fn(),
  getAdminAccess: vi.fn(),
  navigate: vi.fn(),
  signedIn: vi.fn(),
  useSearch: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: ComponentType }) => ({
    options,
    useSearch: mocks.useSearch,
  }),
  useNavigate: () => mocks.navigate,
  Link: ({ to, search, children }: { to: string; search?: { mode: string }; children: ReactNode }) =>
    <a href={search ? `${to}?mode=${search.mode}` : to}>{children}</a>,
}));
vi.mock("@/components/Brand", () => ({ Brand: () => <span>Nupitals</span> }));
vi.mock("@/components/GoogleButton", () => ({ GoogleButton: () => null }));
vi.mock("@/hooks/use-signed-in", () => ({ useSignedIn: mocks.signedIn }));
vi.mock("@/integrations/supabase/browser", () => ({ supabase: { auth: mocks } }));
vi.mock("@/lib/admin.functions", () => ({ getAdminAccess: mocks.getAdminAccess }));

import { Route as AuthRoute } from "@/routes/auth";
import { Route as ResetRoute } from "@/routes/reset-password";

const Auth = AuthRoute.options.component!;
const Reset = ResetRoute.options.component!;

beforeEach(() => {
  vi.resetAllMocks();
  window.history.replaceState(null, "", "/reset-password");
  mocks.initialize.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signedIn.mockReturnValue(false);
  mocks.useSearch.mockReturnValue({});
});

afterEach(cleanup);

describe("password recovery", () => {
  it("does not render a password field while the callback is being checked", () => {
    mocks.initialize.mockReturnValue(new Promise(() => {}));
    render(<Reset />);
    expect(screen.getByRole("status")).toHaveTextContent("Checking your reset link");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("does not accept a recovery marker without a session", async () => {
    window.history.replaceState(null, "", "/reset-password#type=recovery");
    render(<Reset />);
    expect(await screen.findByText(/this reset link is invalid/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /request a new reset link/i })).toHaveAttribute(
      "href", "/auth?mode=forgot",
    );
  });

  it.each(["?error_code=otp_expired", "#error=access_denied"])(
    "does not fall back to an existing session for an error URL (%s)",
    async (suffix) => {
      window.history.replaceState(null, "", `/reset-password${suffix}`);
      mocks.getSession.mockResolvedValue({ data: { session: {} }, error: null });
      render(<Reset />);
      expect(await screen.findByText(/this reset link is invalid/i)).toBeInTheDocument();
      expect(mocks.getSession).not.toHaveBeenCalled();
    },
  );

  it("does not fall back to a stored session after the SDK rejects the callback", async () => {
    mocks.initialize.mockResolvedValue({ error: new Error("expired") });
    mocks.getSession.mockResolvedValue({ data: { session: {} }, error: null });
    render(<Reset />);
    expect(await screen.findByText(/this reset link is invalid/i)).toBeInTheDocument();
    expect(mocks.getSession).not.toHaveBeenCalled();
  });

  it("offers a retry instead of leaving a disabled form if the session check fails", async () => {
    mocks.getSession.mockRejectedValue(new Error("network unavailable"));
    render(<Reset />);
    expect(await screen.findByText(/couldn't check your reset link/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
  });

  it("lets a visitor with a session save their password and returns them to sign-in", async () => {
    mocks.getSession.mockResolvedValue({ data: { session: {} }, error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
    render(<Reset />);
    fireEvent.change(await screen.findByLabelText("New password"), { target: { value: "test-password" } });
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: "/auth", replace: true }));
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: "test-password" });
  });

  it("opens the reset request directly even with a pre-existing sign-in", async () => {
    mocks.useSearch.mockReturnValue({ mode: "forgot" });
    mocks.signedIn.mockReturnValue(true);
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    render(<Auth />);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/a reset link is on its way/i);
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith("test@example.com", {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    expect(mocks.getAdminAccess).not.toHaveBeenCalled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});

it("allows unconfirmed users to request a fresh signup link just once per prompt", async () => {
  mocks.signInWithPassword.mockResolvedValue({ error: { code: "email_not_confirmed" } });
  mocks.resend.mockResolvedValue({ error: null });
  render(<Auth />);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  fireEvent.click(await screen.findByRole("button", { name: "Resend confirmation link" }));
  await waitFor(() => expect(screen.queryByText("Resend confirmation link")).toBeNull());
  expect(mocks.resend).toHaveBeenCalledWith({
    type: "signup", email: "test@example.com", options: { emailRedirectTo: window.location.origin + "/auth" },
  });
});

it("removes callback errors without displaying provider details", async () => {
  window.history.replaceState(null, "", "/auth#error=access_denied&error_description=private");
  render(<Auth />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in didn't finish");
  expect(window.location.hash).toBe("");
  expect(screen.queryByText(/private/)).toBeNull();
});

describe("returning to shared login", () => {
  beforeEach(() => {
    window.history.replaceState(null, "", "/auth");
    mocks.signedIn.mockReturnValue(true);
  });
  afterEach(() => window.sessionStorage.removeItem("pendingInvite"));

  it.each([
    [true, false, "/admin-verify"],
    [true, true, "/admin"],
    [false, false, "/dashboard"],
  ] as const)("routes admin=%s verified=%s to %s", async (isAdmin, verified, to) => {
    mocks.getAdminAccess.mockResolvedValue({ isAdmin, verified });
    render(<Auth />);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to, replace: true }));
  });

  it("surfaces a role check failure without guessing a destination", async () => {
    mocks.getAdminAccess.mockRejectedValue(new Error("unavailable"));
    render(<Auth />);
    expect(await screen.findByRole("status")).toHaveTextContent("couldn't check your account access");
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it("keeps the invite after a failed callback with an old session until sign-in succeeds", async () => {
    window.history.replaceState(null, "", "/auth?error=access_denied");
    window.sessionStorage.setItem("pendingInvite", "test-invite");
    mocks.signInWithPassword.mockResolvedValueOnce({ error: { code: "invalid_credentials" } }).mockResolvedValueOnce({ error: null });
    render(<Auth />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "test@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "test-password" } });
    const submit = screen.getByRole("button", { name: "Sign in" });
    fireEvent.click(submit);
    await waitFor(() => expect(submit).toBeEnabled());
    expect(window.sessionStorage.getItem("pendingInvite")).toBe("test-invite");
    expect(mocks.navigate).not.toHaveBeenCalled();
    fireEvent.click(submit);
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/invite/$token", params: { token: "test-invite" }, replace: true,
    }));
    expect(window.sessionStorage.getItem("pendingInvite")).toBeNull();
    expect(mocks.getAdminAccess).not.toHaveBeenCalled();
  });
});
