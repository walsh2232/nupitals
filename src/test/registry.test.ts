import { expect, it } from "vitest";
import { parseContent, contentForSave, validRegistry } from "@/lib/site-types";

it("round trips registry links and supports older home pages", () => {
  expect(parseContent({}).registries).toEqual([]);
  const registries = [{ name: "Honeymoon", url: "https://example.org/fund", note: "Thank you" }];
  expect(parseContent(contentForSave(parseContent({ registries }))).registries).toEqual(registries);
  expect(registries.every(validRegistry)).toBe(true);
});

it.each(["javascript:alert(1)", "//example.org", "https://shop@example.org", "http://example.org"])("rejects unsafe registry %s", (url) => {
  expect(validRegistry({ name: "Shop", url, note: "" })).toBe(false);
});

it("keeps branding optional for both existing and newly saved pages", () => {
  expect(parseContent({}).showBranding).toBe(false);
  expect(parseContent(contentForSave(parseContent({ showBranding: true }))).showBranding).toBe(true);
});
