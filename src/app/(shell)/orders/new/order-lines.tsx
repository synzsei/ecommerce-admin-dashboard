"use client";

import { useRef } from "react";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { ProductImage } from "@/components/product-image";
import { StatusDot } from "@/components/status-dot";
import { TextField } from "@/components/text-field";
import { formatMoney, type Currency } from "@/operations/money";
import type { SellableVariant } from "@/operations/orders";
import { formatCount, quantityInput } from "@/operations/quantity";

/** An Order Line that is being put together. */
export type DraftLine = {
  variant: SellableVariant;
  /** As it is typed. */
  quantity: string;
};

/** The quantity of a line as a number, or nothing while it makes no sense. */
export const readQuantity = ({ quantity }: DraftLine) => quantityInput.safeParse(quantity).data;

type OrderLinesProps = {
  lines: DraftLine[];
  currency: Currency;
  onChange: (lines: DraftLine[]) => void;
};

/** What was added to the Order so far, to change how many or take it out again. */
export function OrderLines({ lines, currency, onChange }: OrderLinesProps) {
  const statusRef = useRef<HTMLParagraphElement>(null);

  function setQuantity(id: string, quantity: string) {
    onChange(lines.map((line) => (line.variant.id === id ? { ...line, quantity } : line)));
  }

  function remove(id: string) {
    onChange(lines.filter(({ variant }) => variant.id !== id));
    // The button that was pressed goes with the line.
    statusRef.current?.focus();
  }

  return (
    <Card title="Order Lines" className="sm:col-span-2">
      <p ref={statusRef} role="status" tabIndex={-1}>
        {lines.length === 0
          ? "Nothing yet. Add what is ordered from the Variants on sale."
          : `${lines.length} ${lines.length === 1 ? "Order Line" : "Order Lines"}`}
      </p>
      <ul aria-label="Order Lines" className="flex flex-col">
        {lines.map((line) => (
          <li
            key={line.variant.id}
            className="flex flex-col gap-3 border-t border-border py-4 first:border-t-0"
          >
            <Line
              line={line}
              currency={currency}
              onQuantity={(quantity) => setQuantity(line.variant.id, quantity)}
              onRemove={() => remove(line.variant.id)}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}

type LineProps = {
  line: DraftLine;
  currency: Currency;
  onQuantity: (quantity: string) => void;
  onRemove: () => void;
};

function Line({ line, currency, onQuantity, onRemove }: LineProps) {
  const { name, price, stock, image } = line.variant;
  const quantity = readQuantity(line);
  const isShort = quantity !== undefined && quantity > stock;

  return (
    <>
      <div className="flex items-center gap-3">
        <ProductImage src={image} />
        <span className="min-w-0 flex-1 wrap-anywhere">
          <span className="block font-medium">{name}</span>
          <span className="text-muted-foreground">{formatMoney(price, currency)} each</span>
        </span>
        <span className="font-medium tabular-nums">
          {quantity === undefined ? "–" : formatMoney(price * quantity, currency)}
        </span>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-28">
          <TextField
            label="Quantity"
            aria-label={`Quantity of ${name}`}
            inputMode="numeric"
            autoComplete="off"
            value={line.quantity}
            onChange={(event) => onQuantity(event.target.value)}
          />
        </div>
        <Button variant="secondary" onClick={onRemove}>
          Remove <span className="sr-only">{name}</span>
        </Button>
        {isShort && (
          <p className="flex min-h-11 items-center gap-2">
            <StatusDot tone="warning" />
            {stock === 0 ? "Out of stock" : `Only ${formatCount(stock)} in stock`}
          </p>
        )}
      </div>
    </>
  );
}
