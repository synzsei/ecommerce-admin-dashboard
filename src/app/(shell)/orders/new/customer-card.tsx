"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import type { Customer } from "@/operations/customers";
import { NewCustomerDialog } from "./new-customer-dialog";
import { SearchList, type Found } from "./search-list";
import type { OrderLink } from "./use-order-link";

export type FoundCustomer = Pick<Customer, "id" | "name" | "email" | "phone">;

type CustomerCardProps = {
  /** Who the Order is for, once that is chosen. */
  customer: Customer | null;
  customers: Found<FoundCustomer>;
  canCreate: boolean;
  link: OrderLink;
};

const describeContact = ({ email, phone }: Pick<Customer, "email" | "phone">) =>
  [email, phone].filter(Boolean).join(" · ");

/** Finds or creates the Customer who orders. */
export function CustomerCard({ customer, customers, canCreate, link }: CustomerCardProps) {
  const { isLoading, open } = link;
  const startRef = useFocusOnChange(customer?.id);
  const choose = (id: string) => open({ customer: id, customers: "" });

  return (
    <Card title="Customer" className="sm:col-span-2">
      <p ref={startRef} tabIndex={-1} className="wrap-anywhere">
        {customer ? (
          <span className="font-medium">{customer.name}</span>
        ) : (
          "Choose who the Order is for."
        )}
      </p>
      {customer ? (
        <>
          <p className="text-muted-foreground wrap-anywhere">{describeContact(customer)}</p>
          <div>
            <Button variant="secondary" disabled={isLoading} onClick={() => open({ customer: "" })}>
              Choose another
            </Button>
          </div>
        </>
      ) : (
        <>
          {canCreate && <NewCustomerDialog onChosen={choose} />}
          <SearchList
            names={{ one: "Customer", many: "Customers" }}
            label="Search by name, email or phone"
            found={customers}
            isLoading={isLoading}
            onSearch={(text) => open({ customers: text })}
          >
            {(found) => (
              <>
                <span className="min-w-0 flex-1 basis-40 wrap-anywhere">
                  <span className="block font-medium">{found.name}</span>
                  <span className="text-muted-foreground">{describeContact(found)}</span>
                </span>
                <Button variant="secondary" disabled={isLoading} onClick={() => choose(found.id)}>
                  Choose <span className="sr-only">{found.name}</span>
                </Button>
              </>
            )}
          </SearchList>
        </>
      )}
    </Card>
  );
}

/** Moves the focus here when the value changes, because the button that was pressed is then gone. */
function useFocusOnChange(value: string | undefined) {
  const ref = useRef<HTMLParagraphElement>(null);
  const last = useRef(value);
  useEffect(() => {
    if (value === last.current) return;
    last.current = value;
    ref.current?.focus();
  }, [value]);
  return ref;
}
