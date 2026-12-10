import { describe, expect, it } from "vitest";

import { canRevokeAdmin } from "@/lib/admin-rules";

describe("staff admin access", () => {
  it("does not let an admin remove their own access", () => {
    expect(canRevokeAdmin("owner", "owner")).toBe(false);
  });

  it("lets an admin remove another staff member's access", () => {
    expect(canRevokeAdmin("owner", "staff")).toBe(true);
  });
});
