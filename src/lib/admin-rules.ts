export function canRevokeAdmin(currentUserId: string, targetUserId: string): boolean {
  return currentUserId !== targetUserId;
}
