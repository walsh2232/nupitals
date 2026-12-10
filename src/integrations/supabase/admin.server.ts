import { createClient } from "@supabase/supabase-js";
import { publicConfig } from "./config";
import type { Database } from "./types";

function createAdminClient() {
  const secret = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!secret) throw new Error("Set SUPABASE_SERVICE_ROLE_KEY in the server environment.");
  return createClient<Database>(publicConfig().url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

// Request handlers check access before first use. This client bypasses RLS.
let client: ReturnType<typeof createAdminClient> | undefined;
export const supabaseAdmin = new Proxy({} as ReturnType<typeof createAdminClient>, {
  get(_, property) {
    client ??= createAdminClient();
    return Reflect.get(client, property);
  },
});
