export function usesStaffEmailVerification(role: unknown): boolean {
  return role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'WORKER' || role === 'OFFICER';
}
