"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { BentoGrid, Card } from "@/components/card";
import { ChangeMessage } from "@/components/change-message";
import { ProductImage } from "@/components/product-image";
import { TextAreaField } from "@/components/text-area-field";
import { TextField } from "@/components/text-field";
import type { Customer } from "@/operations/customers";
import { amountInput, formatMoney, writeAmount } from "@/operations/money";
import { addUpOrder } from "@/operations/order-totals";
import type { getOrderTerms, SellableVariant } from "@/operations/orders";
import { formatCount } from "@/operations/quantity";
import { place } from "../actions";
import { OrderAmounts } from "../order-amounts";
import { CustomerCard, type FoundCustomer } from "./customer-card";
import { OrderLines, readQuantity, type DraftLine } from "./order-lines";
import { SearchList, type Found } from "./search-list";
import { useOrderLink } from "./use-order-link";

type Terms = Awaited<ReturnType<typeof getOrderTerms>>;

type OrderFormProps = {
  terms: Terms;
  customer: Customer | null;
  canCreateCustomer: boolean;
  customers: Found<FoundCustomer>;
  sellable: Found<SellableVariant>;
};

/** What the Order comes to as it is now, or nothing while something typed makes no sense. */
function addUpDraft(draft: DraftLine[], fee: string, { taxRate }: Terms) {
  const shippingFee = amountInput("a shipping fee").safeParse(fee).data;
  if (shippingFee === undefined) return undefined;
  const lines = draft.flatMap((line) => {
    const quantity = readQuantity(line);
    return quantity === undefined ? [] : [{ price: line.variant.price, quantity }];
  });
  return lines.length < draft.length ? undefined : addUpOrder({ lines, taxRate, shippingFee });
}

/** Puts an Order together and places it. */
export function OrderForm({
  terms,
  customer,
  canCreateCustomer,
  customers,
  sellable,
}: OrderFormProps) {
  const router = useRouter();
  const { isPending, result, change } = useChange();
  const link = useOrderLink();
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [shippingFee, setShippingFee] = useState(writeAmount(terms.shippingFee));
  // Until it is typed, the address is that of whoever is chosen. One typed for someone does not go to
  // whoever is chosen instead, but one typed before anyone was chosen is for all of them.
  const [typed, setTyped] = useState<{ address: string; customerId?: string }>();
  /** Made up when it is first placed, and kept for every other try. */
  const draftId = useRef<string>(undefined);
  const { currency, taxRate } = terms;
  const isForAnyone = typed?.customerId === undefined && Boolean(typed?.address.trim());
  const address =
    typed && (isForAnyone || typed.customerId === customer?.id)
      ? typed.address
      : (customer?.address ?? "");
  const amounts = addUpDraft(lines, shippingFee, terms);

  function add(variant: SellableVariant) {
    const existing = lines.find((line) => line.variant.id === variant.id);
    if (!existing) return setLines([...lines, { variant, quantity: "1" }]);
    const quantity = String((readQuantity(existing) ?? 0) + 1);
    setLines(lines.map((line) => (line === existing ? { variant, quantity } : line)));
  }

  function submit() {
    let number: number | undefined;
    const id = (draftId.current ??= crypto.randomUUID());
    change(
      async () => {
        const outcome = await place({
          draftId: id,
          customerId: customer?.id ?? "",
          lines: lines.map(({ variant, quantity }) => ({ variantId: variant.id, quantity })),
          address,
          shippingFee,
          quoted: amounts && { total: amounts.total, currency },
        });
        number = outcome.number;
        // Their prices or stock may be why it was refused.
        const findNow = ({ id }: SellableVariant) => outcome.sellable?.find((now) => now.id === id);
        if (outcome.sellable) {
          // What was changed in the meantime stays.
          setLines((lines) =>
            lines.map((line) => ({ ...line, variant: findNow(line.variant) ?? line.variant })),
          );
        }
        return outcome;
      },
      "The Order was placed.",
      () => router.push(`/orders/${number}`),
    );
  }

  return (
    <BentoGrid>
      <CustomerCard
        customer={customer}
        customers={customers}
        canCreate={canCreateCustomer}
        link={link}
      />
      <Card title="Variants on sale" className="sm:col-span-2">
        <SearchList
          names={{ one: "Variant", many: "Variants" }}
          label="Search by name or SKU"
          found={sellable}
          isLoading={link.isLoading}
          onSearch={(text) => link.open({ variants: text })}
        >
          {(variant) => (
            <>
              <ProductImage src={variant.image} />
              <span className="min-w-0 flex-1 basis-40 wrap-anywhere">
                <span className="block font-medium">{variant.name}</span>
                <span className="text-muted-foreground">
                  {variant.sku} · {formatMoney(variant.price, currency)} ·{" "}
                  {variant.stock === 0 ? "out of stock" : `${formatCount(variant.stock)} in stock`}
                </span>
              </span>
              <Button
                variant="secondary"
                disabled={variant.stock === 0}
                onClick={() => add(variant)}
              >
                Add <span className="sr-only">{variant.name}</span>
              </Button>
            </>
          )}
        </SearchList>
      </Card>
      <OrderLines lines={lines} currency={currency} onChange={setLines} />
      <Card title="Shipping" className="lg:col-span-1">
        <TextAreaField
          label="Shipping address"
          rows={4}
          autoComplete="off"
          value={address}
          onChange={(event) => setTyped({ address: event.target.value, customerId: customer?.id })}
        />
        <TextField
          label={`Shipping fee (${currency})`}
          inputMode="decimal"
          autoComplete="off"
          value={shippingFee}
          onChange={(event) => setShippingFee(event.target.value)}
        />
      </Card>
      <Card title="Total" tone="tint" className="lg:col-span-1">
        {amounts ? (
          <OrderAmounts amounts={amounts} taxRate={taxRate} currency={currency} />
        ) : (
          <p>Fill in every quantity and the shipping fee to see what it comes to.</p>
        )}
        <div className="mt-auto flex flex-col gap-3 pt-3">
          <ChangeMessage result={result} />
          <Button disabled={isPending} onClick={submit}>
            {isPending ? "Placing…" : "Place Order"}
          </Button>
        </div>
      </Card>
    </BentoGrid>
  );
}
