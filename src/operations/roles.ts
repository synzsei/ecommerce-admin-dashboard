/** Every Role there is, from the one that may do most to the one that may do least. */
export const roles = ["owner", "admin", "manager", "support"] as const;
export type Role = (typeof roles)[number];

export const roleNames: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  manager: "Manager",
  support: "Support",
};
