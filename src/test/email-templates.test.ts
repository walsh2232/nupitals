// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";

const templates = {
  confirmation: await readFile(new URL("../../supabase/templates/confirmation.html", import.meta.url), "utf8"),
  recovery: await readFile(new URL("../../supabase/templates/recovery.html", import.meta.url), "utf8"),
};

it.each(Object.entries(templates))("%s uses the Supabase confirmation URL for both links", (_name, html) => {
  expect(html.match(/{{ \.ConfirmationURL }}/g)).toHaveLength(3);
  expect(html).toMatch(/href="{{ \.ConfirmationURL }}"/);
  expect(html).toContain(">{{ .ConfirmationURL }}</a>");
});

it("keeps confirmation and recovery copy specific to their purpose", () => {
  expect(templates.confirmation).toContain("Confirm your Nupitals account");
  expect(templates.confirmation).toContain("request another confirmation email");
  expect(templates.confirmation).toContain("If you didn’t create a Nupitals account");

  expect(templates.recovery).toContain("Reset your Nupitals password");
  expect(templates.recovery).toContain("request another password reset");
  expect(templates.recovery).toContain("If you didn’t request a password reset");
});

it.each(Object.entries(templates))("%s is mobile-friendly and contains no remote or active content", (_name, html) => {
  expect(html).toContain('<html lang="en">');
  expect(html).toContain('name="viewport"');
  expect(html).toContain("font-size: 16px");
  expect(html).toContain("overflow-wrap: anywhere");
  expect(html).not.toMatch(/https?:\/\/|<script\b|<img\b|<iframe\b|<link\b|<style\b|\son[a-z]+\s*=/i);
  expect(html).not.toMatch(/utm_|tracking|pixel/i);
});
