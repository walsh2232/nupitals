import { createContext, useContext } from "react";

// null while the session is still being read in the browser.
export const SignedInContext = createContext<boolean | null>(null);

export function useSignedIn(): boolean | null {
  return useContext(SignedInContext);
}
