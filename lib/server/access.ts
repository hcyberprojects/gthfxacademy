export const STAFF = ["superadmin", "admin", "developer"] as const;
export const TIERS = ["free", "smc", "vip", "vvip"] as const;

export function isStaff(role: string) {
  return (STAFF as readonly string[]).includes(role);
}

export function canAccess(
  user: { role: string; tier: string },
  course: { tiers?: string[] | null; published?: boolean },
  enrolled = false,
) {
  if (isStaff(user.role)) return true;
  if (course.published === false) return false;
  const tiers = course.tiers || [];
  if (tiers.length === 0) return true;
  if (tiers.includes(user.tier)) return true;
  return enrolled;
}

export function signalTiers(user: { role: string; tier: string }) {
  if (isStaff(user.role) || user.tier === "vvip") return ["free", "vip", "vvip"];
  if (user.tier === "vip") return ["free", "vip"];
  return ["free"];
}
