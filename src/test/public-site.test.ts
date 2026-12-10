import { beforeEach, describe, expect, it, vi } from "vitest";
import { supabaseAdmin } from "@/integrations/supabase/admin.server";
import { hashGuestPassword, loadPublicSite, lookupByName } from "@/lib/public-site.server";

vi.mock("@/integrations/supabase/admin.server", () => ({ supabaseAdmin: { from: vi.fn() } }));

// Serve only the reads expected for these two cases. A household or site-content
// read indicates that the handler continued past the access check.
function stubReads(wedding: { id: string; privacy: string; guest_password_hash: string | null }, pages: unknown[][] = []) {
  vi.mocked(supabaseAdmin.from).mockImplementation(((table: string) => {
    const chain = () => vi.fn().mockReturnThis();
    if (table === "weddings" || table === "wedding_plans") {
      const row = table === "weddings" ? wedding : null;
      return { select: chain(), eq: chain(), maybeSingle: async () => ({ data: row, error: null }) };
    }
    if (table === "guests") {
      const rows = pages.shift() ?? [];
      return Object.assign(Promise.resolve({ data: rows, error: null }), {
        select: chain(), eq: chain(), order: chain(), limit: chain(), gt: chain(),
      });
    }
    throw new Error(`Unexpected access to ${table}`);
  }) as unknown as typeof supabaseAdmin.from);
}

describe("public wedding access", () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it("keeps password-protected content locked when its stored hash is missing", async () => {
    stubReads({ id: "w", privacy: "password", guest_password_hash: null });
    expect((await loadPublicSite("test", "guess")).status).toBe("locked");
    expect(await lookupByName("test", "Anna Muller", undefined)).toEqual({ status: "locked" });
  });

  it("uses a fresh salt for new guest passwords and rejects incorrect guesses", async () => {
    const hash = await hashGuestPassword("w", "correct password");
    expect(hash).toMatch(/^pbkdf2-sha256\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
    expect(await hashGuestPassword("w", "correct password")).not.toBe(hash);
    stubReads({ id: "w", privacy: "password", guest_password_hash: hash });
    expect((await loadPublicSite("test", "wrong password")).status).toBe("locked");
  });

  it("requires a personal link for identical names in different households across pages", async () => {
    const guest = { first_name: "Anna", last_name: "Muller" };
    stubReads({ id: "w", privacy: "public", guest_password_hash: null }, [
      [{ ...guest, id: "a", household_id: "one" }],
      [{ ...guest, id: "b", household_id: "two" }],
    ]);
    expect(await lookupByName("test", "Anna Muller", undefined)).toEqual({ status: "use_link" });
  });
});
