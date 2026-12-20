import { describe, expect, it } from "vitest";

import { adminSessionVerified, canRevokeAdmin } from "@/lib/admin-rules";

describe("staff admin access", () => {
  it("does not let an admin remove their own access", () => {
    expect(canRevokeAdmin("owner", "owner")).toBe(false);
  });

  it("lets an admin remove another staff member's access", () => {
    expect(canRevokeAdmin("owner", "staff")).toBe(true);
  });
});

it("requires a verified authenticator session even for an administrator", () => {
  expect(adminSessionVerified({})).toBe(false);
  expect(adminSessionVerified({ aal: "aal1", amr: [{ method: "password" }] })).toBe(false);
  expect(adminSessionVerified({ aal: "aal2", amr: [{ method: "password" }] })).toBe(false);
  expect(adminSessionVerified({ aal: "aal2", amr: [{ method: "totp" }] })).toBe(true);
  expect(adminSessionVerified({ aal: "aal2", amr: [{ method: "mfa/totp" }] })).toBe(true);
});
