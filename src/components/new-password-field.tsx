import { PASSWORD_LENGTH } from "@/operations/password";
import { TextField } from "./text-field";

type NewPasswordFieldProps = Omit<
  React.ComponentProps<typeof TextField>,
  "type" | "autoComplete" | "required" | "minLength" | "maxLength"
>;

/** For choosing a password. The label is followed by how long it has to be. */
export function NewPasswordField({ label, ...props }: NewPasswordFieldProps) {
  return (
    <TextField
      label={`${label}, at least ${PASSWORD_LENGTH.min} characters`}
      type="password"
      autoComplete="new-password"
      required
      minLength={PASSWORD_LENGTH.min}
      maxLength={PASSWORD_LENGTH.max}
      {...props}
    />
  );
}
