"use client";

import { EditForm } from "@/app/edit-form";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { TextField } from "@/components/text-field";
import type { TrackingInput } from "@/operations/order-changes";
import type { FulfillmentStatus } from "@/operations/order-status";
import { deliver, saveTracking, ship } from "./actions";

type ShippingFormProps = {
  number: number;
  status: FulfillmentStatus;
  /** The carrier and tracking number, as someone would type them. */
  saved: TrackingInput;
};

/** Takes an Order to its next Fulfillment Status, and keeps who delivers it. */
export function ShippingForm({ number, status, saved }: ShippingFormProps) {
  // Out here, because each step takes away the button that was pressed.
  const { isPending, result, change } = useChange();

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const tracking = {
      carrier: String(form.get("carrier")),
      trackingNumber: String(form.get("trackingNumber")),
    };
    change(() => ship(number, tracking), "The Order is now Shipped.");
  }

  return (
    <>
      <ChangeMessage result={result} />
      {status === "unfulfilled" && (
        <form onSubmit={submit} className="flex flex-col items-start gap-4">
          <div className="flex w-full flex-col gap-4">
            <TrackingFields saved={saved} />
          </div>
          <p className="text-muted-foreground">
            Both can be left blank and added later. The address can no longer change once the Order
            is shipped.
          </p>
          <Button type="submit" disabled={isPending}>
            {isPending ? "Saving…" : "Mark Shipped"}
          </Button>
        </form>
      )}
      {status === "shipped" && (
        <div>
          <Button
            disabled={isPending}
            onClick={() => change(() => deliver(number), "The Order is now Delivered.")}
          >
            {isPending ? "Saving…" : "Mark Delivered"}
          </Button>
        </div>
      )}
      {status !== "unfulfilled" && (
        <EditForm
          what="carrier and tracking number"
          saved={saved}
          onSave={saveTracking.bind(null, number)}
        >
          <TrackingFields saved={saved} />
        </EditForm>
      )}
    </>
  );
}

function TrackingFields({ saved }: Pick<ShippingFormProps, "saved">) {
  return (
    <>
      <TextField label="Carrier" name="carrier" autoComplete="off" defaultValue={saved.carrier} />
      <TextField
        label="Tracking number"
        name="trackingNumber"
        autoComplete="off"
        defaultValue={saved.trackingNumber}
      />
    </>
  );
}
