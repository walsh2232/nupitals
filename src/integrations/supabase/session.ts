import { createClient } from "@supabase/supabase-js";
import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { supabase } from "./browser";
import { publicConfig } from "./config";
import type { Database } from "./types";

export const attachSupabaseAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});

export const requireSupabaseAuth = createMiddleware({ type: "function" }).server(async ({ next }) => {
  const authorization = getRequest().headers.get("authorization") ?? "";
  const token = /^Bearer ([^\s,]+)$/.exec(authorization)?.[1];
  if (!token) throw new Error("Sign in to continue.");

  const { url, key } = publicConfig();
  const userClient = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await userClient.auth.getClaims(token);
  if (error || !data?.claims.sub) throw new Error("Your session is invalid. Sign in again.");
  return next({ context: { supabase: userClient, userId: data.claims.sub, claims: data.claims } });
});
