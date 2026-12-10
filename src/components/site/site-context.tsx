import { createContext, useContext } from "react";

import type { SiteData } from "@/lib/site-types";

export interface PublicSiteContext {
  site: SiteData;
  password?: string;
}

export const SiteContext = createContext<PublicSiteContext | null>(null);

export function usePublicSite(): PublicSiteContext {
  const value = useContext(SiteContext);
  if (!value) throw new Error("Wedding site is not loaded");
  return value;
}
