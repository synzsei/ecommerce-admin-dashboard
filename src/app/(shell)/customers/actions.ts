"use server";

import { makeChange } from "@/app/make-change";
import type { Outcome } from "@/app/outcome";
import {
  changeCustomer,
  createCustomer,
  EmailTakenError,
  type CustomerInput,
} from "@/operations/customers";
import type { StaffMember } from "@/operations/staff-member";
import { getDependencies } from "@/server/dependencies";

/** If another Customer has the email address, the outcome also leads to them. */
async function changeCustomers(work: (actor: StaffMember) => Promise<void>): Promise<Outcome> {
  let link: Outcome["link"];
  const outcome = await makeChange(
    async (actor) => {
      try {
        await work(actor);
      } catch (error) {
        if (error instanceof EmailTakenError) {
          const { id, name } = error.customer;
          link = { href: `/customers/${id}`, label: `Open ${name}` };
        }
        throw error;
      }
    },
    // What was typed stays, also if the Customer is gone.
    { refreshesAfterRefusal: false },
  );
  return { ...outcome, link };
}

/** Also returns the id of the new Customer, for opening their page. */
export async function create(input: CustomerInput): Promise<Outcome & { id?: string }> {
  let id: string | undefined;
  const outcome = await changeCustomers(async (actor) => {
    id = await createCustomer(getDependencies(), actor, input);
  });
  return { ...outcome, id };
}

export async function change(id: string, changes: Partial<CustomerInput>) {
  return changeCustomers((actor) => changeCustomer(getDependencies(), actor, id, changes));
}
