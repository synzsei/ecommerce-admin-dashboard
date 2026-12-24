import type { role, staffMember } from "@/server/db/schema";

export type Role = (typeof role.enumValues)[number];

/** A Staff Member as operations see them: the one acting, or one being read. */
export type StaffMember = Pick<typeof staffMember.$inferSelect, "id" | "name" | "email" | "role">;
