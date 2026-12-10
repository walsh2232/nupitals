import { describe, expect, it } from "vitest";

import { contentForSave, parseContent } from "@/lib/site-types";

describe("homepage presentation", () => {
  it("uses the design's cover and shows the countdown for existing sites", () => {
    const content = parseContent({ welcome: "Welcome" });
    expect(content.coverLayout).toBe("theme");
    expect(content.showCountdown).toBe(true);
  });

  it("keeps an explicit cover layout and a hidden countdown when saving", () => {
    const content = parseContent({ coverLayout: "split", showCountdown: false });
    expect(contentForSave(content)).toMatchObject({ coverLayout: "split", showCountdown: false });
  });

  it("rejects an unknown cover layout", () => {
    expect(parseContent({ coverLayout: "diagonal" }).coverLayout).toBe("theme");
  });
});
