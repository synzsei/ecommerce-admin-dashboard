"use client";

import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { recordPayment } from "./actions";

type PaymentFormProps = { number: number; isUnpaid: boolean };

/** Records the payment of an Order, and stays to say so once it is paid. */
export function PaymentForm({ number, isUnpaid }: PaymentFormProps) {
  const { isPending, result, change } = useChange();

  return (
    <>
      <ChangeMessage result={result} />
      {isUnpaid && (
        <>
          <p>
            Record the payment once the Store has the money. This does not collect any: it only
            notes that it was paid. Sales count from the day it is recorded.
          </p>
          <div>
            <Button
              disabled={isPending}
              onClick={() => change(() => recordPayment(number), "The payment was recorded.")}
            >
              {isPending ? "Recording…" : "Record payment"}
            </Button>
          </div>
        </>
      )}
    </>
  );
}
