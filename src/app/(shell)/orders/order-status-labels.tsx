import { StatusDot } from "@/components/status-dot";
import {
  fulfillmentStatusNames,
  paymentStatusNames,
  type FulfillmentStatus,
  type PaymentStatus,
} from "@/operations/order-status";

const paymentTones = {
  unpaid: "warning",
  paid: "success",
  "partially-refunded": "neutral",
  refunded: "neutral",
} as const;

export function PaymentStatusLabel({ status }: { status: PaymentStatus }) {
  return (
    <span className="inline-flex items-center gap-2">
      <StatusDot tone={paymentTones[status]} />
      {paymentStatusNames[status]}
    </span>
  );
}

const fulfillmentTones = {
  unfulfilled: "warning",
  shipped: "neutral",
  delivered: "success",
} as const;

export function FulfillmentStatusLabel({ status }: { status: FulfillmentStatus }) {
  return (
    <span className="inline-flex items-center gap-2">
      <StatusDot tone={fulfillmentTones[status]} />
      {fulfillmentStatusNames[status]}
    </span>
  );
}
