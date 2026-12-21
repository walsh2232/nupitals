import { describe, expect, it } from "vitest";

import { renderGuestEmail } from "@/lib/guest-email";

const fixture = {
  subject: "You're invited — 欢迎",
  body: "First line\r\nSecond line & more",
  household: "García 家",
  slug: "alex-and-sam",
  token: "12345678-1234-1234-1234-123456789abc",
};

describe("renderGuestEmail", () => {
  it("renders a canonical personal link, Unicode and line breaks in both formats", () => {
    const email = renderGuestEmail(fixture);
    const url = `https://nupitals.com/w/${fixture.slug}/rsvp?t=${fixture.token}`;
    expect(email.subject).toBe(fixture.subject);
    expect(email.text).toContain(`Hello García 家,\n\nFirst line\nSecond line & more\n\nRSVP: ${url}`);
    expect(email.html).toContain("First line<br>Second line &amp; more");
    expect(email.html).toContain(`href="${url}"`);
    expect(email.html).toContain("Anyone with it can view and change your replies");
    expect(email.text).toContain("Anyone with it can view and change your replies");
  });

  it("escapes untrusted content without turning it into markup or additional links", () => {
    const email = renderGuestEmail({
      ...fixture,
      subject: `A <script>alert("x")</script> & 'hello'`,
      household: `<img src=x onerror="alert(1)">`,
      body: `</p><a href="https://evil.example">click</a>\n<script>alert(1)</script>`,
    });
    const doc = new DOMParser().parseFromString(email.html, "text/html");
    expect(doc.querySelectorAll("script, img")).toHaveLength(0);
    expect(doc.querySelectorAll("a")).toHaveLength(1);
    expect(doc.querySelector("a")?.getAttribute("href")).toBe(`https://nupitals.com/w/${fixture.slug}/rsvp?t=${fixture.token}`);
    expect(doc.title).toBe(`A <script>alert("x")</script> & 'hello'`);
    expect(doc.body.textContent).toContain(`<img src=x onerror="alert(1)">`);
  });

  it.each(["", " \t", "Hello\r\nBcc: other@example.test", "Hi\nthere", "Hi\u0000there", "Hi\u2028there", "Hi\u007fthere"])(
    "rejects unsafe subject %j", (subject) => {
      expect(() => renderGuestEmail({ ...fixture, subject })).toThrow("Invalid email subject");
    },
  );

  it.each([
    ["https://evil.example", fixture.token],
    ["alex-and-sam/../../other", fixture.token],
    ["admin", fixture.token],
    ["Alex", fixture.token],
    [fixture.slug, "https://evil.example"],
    [fixture.slug, `${fixture.token}&next=https://evil.example`],
    [fixture.slug, `${fixture.token}\n`],
  ])("rejects unsafe slug or token %j %j", (slug, token) => {
    expect(() => renderGuestEmail({ ...fixture, slug, token })).toThrow("Invalid personal RSVP details");
  });

  it("isolates each household and canonicalizes UUID case", () => {
    const first = renderGuestEmail(fixture);
    const second = renderGuestEmail({
      ...fixture,
      household: "Other household",
      token: "ABCDEFAB-ABCD-ABCD-ABCD-ABCDEFABCDEF",
    });
    expect(first.text).not.toContain("Other household");
    expect(first.html).not.toContain("abcdefab-abcd-abcd-abcd-abcdefabcdef");
    expect(second.text).not.toContain(fixture.token);
    expect(second.html).not.toContain(fixture.household);
    expect(second.text).toContain("abcdefab-abcd-abcd-abcd-abcdefabcdef");
  });
});
