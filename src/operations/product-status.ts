/** Every Product Status there is, in the order a Product goes through them. */
export const productStatuses = ["draft", "active", "archived"] as const;
export type ProductStatus = (typeof productStatuses)[number];

export const productStatusNames: Record<ProductStatus, string> = {
  draft: "Draft",
  active: "Active",
  archived: "Archived",
};

/** What to tell whoever wants to delete a Product that has been ordered. */
export function explainWhyKept({ name, status }: { name: string; status: ProductStatus }) {
  const advice = status === "archived" ? "It is archived already." : "Archive it instead.";
  return `${name} has been ordered, so it cannot be deleted. ${advice}`;
}
