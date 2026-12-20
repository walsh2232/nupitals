import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CopyLinkButton } from "@/components/CopyLinkButton";

const { success } = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast: { success } }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  success.mockClear();
});

const path = "/w/example-wedding/rsvp?t=synthetic-token";

function renderButton() {
  render(<CopyLinkButton path={path} successMessage="Personal RSVP link copied">Copy link</CopyLinkButton>);
  return screen.getByRole("button", { name: "Copy link" });
}

describe("copying dashboard links", () => {
  it("confirms copying only after the clipboard resolves", async () => {
    let finish!: () => void;
    const writeText = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText } }));
    fireEvent.click(renderButton());

    expect(writeText).toHaveBeenCalledWith(new URL(path, window.location.origin).href);
    expect(success).not.toHaveBeenCalled();
    finish();
    await waitFor(() => expect(success).toHaveBeenCalledWith("Personal RSVP link copied"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each(["unavailable", "rejected"] as const)("offers the exact link for manual copying when clipboard access is %s", async (failure) => {
    const clipboard = failure === "unavailable" ? undefined : { writeText: vi.fn().mockRejectedValue(new Error("Denied")) };
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard }));
    const button = renderButton();
    fireEvent.click(button);

    const input = await screen.findByRole("textbox", { name: "Link to copy" });
    expect(input).toHaveValue(new URL(path, window.location.origin).href);
    expect(input).toHaveAttribute("readonly");
    expect(input).toHaveFocus();
    expect(success).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(button).toHaveFocus());
  });
});
