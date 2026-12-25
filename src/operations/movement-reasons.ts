/** Why stock can change. Orders will bring the first two. */
export const movementReasons = [
  "order",
  "cancellation",
  "restock",
  "correction",
  "damage",
] as const;
export type MovementReason = (typeof movementReasons)[number];

export const movementReasonNames: Record<MovementReason, string> = {
  order: "Order",
  cancellation: "Cancellation",
  restock: "Restock",
  correction: "Correction",
  damage: "Damage",
};
