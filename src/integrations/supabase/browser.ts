import { createClient } from "@supabase/supabase-js";
import type { Database } from "./types";
import { publicConfig } from "./config";

function createBrowserClient() {
  const { url, key } = publicConfig();
  return createClient<Database>(url, key);
}

let client: ReturnType<typeof createBrowserClient> | undefined;
export const supabase = new Proxy({} as ReturnType<typeof createBrowserClient>, {
  get(_, property) {
    client ??= createBrowserClient();
    return Reflect.get(client, property);
  },
});
