import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { GuestEmailPreview } from "@/components/GuestEmailPreview";

const first = {
  subject: "An invitation",
  body: "Welcome\nSee you soon",
  household: "First household",
  slug: "alex-and-sam",
  token: "12345678-1234-1234-1234-123456789abc",
};
const second = {
  ...first,
  household: "Second household",
  token: "abcdefab-abcd-abcd-abcd-abcdefabcdef",
};

afterEach(cleanup);

describe("prepared guest email preview", () => {
  it("only renders the chosen household in an isolated, noninteractive frame while open", async () => {
    render(<><GuestEmailPreview {...first} /><GuestEmailPreview {...second} /></>);
    expect(document.querySelector("iframe")).not.toBeInTheDocument();
    const trigger = screen.getByRole("button", { name: "Preview email for First household" });
    fireEvent.click(trigger);
    const dialog = screen.getByRole("dialog", { name: "Email preview for First household" });
    expect(within(dialog).getByText("An invitation")).toBeInTheDocument();
    expect(within(dialog).getByText(/Hello First household/)).toBeVisible();
    expect(within(dialog).getByText(/Copy message uses the existing copy format/)).toBeInTheDocument();
    const frame = within(dialog).getByTitle("Email visual preview");
    expect(frame).toHaveAttribute("sandbox", "");
    expect(frame.getAttribute("srcdoc")).not.toMatch(/href=|src=/i);
    expect(frame.getAttribute("srcdoc")).toContain("overflow-wrap:anywhere");
    expect(frame).toHaveAttribute("tabindex", "-1");
    expect(frame).toHaveAttribute("aria-hidden", "true");
    expect(frame.getAttribute("srcdoc")).toContain("default-src 'none'");
    expect(frame.getAttribute("srcdoc")).not.toContain(first.token);
    expect(frame.getAttribute("srcdoc")).not.toContain(second.token);
    expect(within(dialog).getByText(/Hello First household/)).toHaveTextContent(first.token);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(document.querySelector("iframe")).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    fireEvent.click(screen.getByRole("button", { name: "Preview email for Second household" }));
    const secondFrame = screen.getByTitle("Email visual preview");
    expect(secondFrame.getAttribute("srcdoc")).not.toContain(second.token);
    expect(secondFrame.getAttribute("srcdoc")).toContain("Second household");
    expect(secondFrame.getAttribute("srcdoc")).not.toContain(first.token);
  });

  it("shows a safe error instead of a frame for invalid prepared data", () => {
    render(<GuestEmailPreview {...first} subject={"Hello\nBcc: other@example.test"} />);
    fireEvent.click(screen.getByRole("button", { name: "Preview email for First household" }));
    expect(screen.getByRole("alert")).toHaveTextContent("cannot be previewed");
    expect(document.querySelector("iframe")).not.toBeInTheDocument();
  });
});
