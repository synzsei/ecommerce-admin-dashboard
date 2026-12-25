/** Why stock can change. The first two always come from an Order. */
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
