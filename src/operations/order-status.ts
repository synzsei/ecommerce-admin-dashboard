/** Every Payment Status there is. */
export const paymentStatuses = ["unpaid", "paid", "partially-refunded", "refunded"] as const;
export type PaymentStatus = (typeof paymentStatuses)[number];

export const paymentStatusNames: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  paid: "Paid",
  "partially-refunded": "Partially Refunded",
  refunded: "Refunded",
};

/** Every Fulfillment Status there is, in the order an Order goes through them. */
export const fulfillmentStatuses = ["unfulfilled", "shipped", "delivered"] as const;
export type FulfillmentStatus = (typeof fulfillmentStatuses)[number];

export const fulfillmentStatusNames: Record<FulfillmentStatus, string> = {
  unfulfilled: "Unfulfilled",
  shipped: "Shipped",
  delivered: "Delivered",
};
