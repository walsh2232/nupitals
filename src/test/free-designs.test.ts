import { expect, it } from "vitest";
import { THEMES, getTheme } from "@/lib/themes";

it("makes the full catalog available without an entitlement", () => {
  expect(THEMES.length).toBeGreaterThanOrEqual(9);
  for (const theme of THEMES) expect(getTheme(theme.id)).toBe(theme);
  expect(getTheme("not-a-theme")).toBe(THEMES[0]);
});
