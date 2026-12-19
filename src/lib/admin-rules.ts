export function canRevokeAdmin(currentUserId: string, targetUserId: string): boolean {
  return currentUserId !== targetUserId;
}

export function adminSessionVerified(claims: { aal?: string; amr?: unknown }) {
  return claims.aal === "aal2" && Array.isArray(claims.amr) &&
    claims.amr.some((entry: unknown) => typeof entry === "object" && entry !== null &&
      "method" in entry && (entry.method === "totp" || entry.method === "mfa/totp"));
}
