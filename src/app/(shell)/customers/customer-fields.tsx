import { TextAreaField } from "@/components/text-area-field";
import { TextField } from "@/components/text-field";
import type { CustomerInput } from "@/operations/customers";

/**
 * Everything that is filled in for a Customer, new or not. The browser is not to offer the details
 * of whoever is typing.
 */
export function CustomerFields({ saved }: { saved?: CustomerInput }) {
  return (
    <>
      <TextField label="Name" name="name" autoComplete="off" required defaultValue={saved?.name} />
      <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="off"
          defaultValue={saved?.email}
        />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="off"
          defaultValue={saved?.phone}
        />
      </div>
      <p className="text-muted-foreground">Fill in at least one of email and phone.</p>
      <TextAreaField
        label="Address"
        name="address"
        autoComplete="off"
        defaultValue={saved?.address}
      />
    </>
  );
}
