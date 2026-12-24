import { Check } from "lucide-react";

type CheckboxProps = Omit<React.ComponentProps<"input">, "className" | "type"> & {
  /** For screen readers, because what it stands next to says it to everyone else. */
  label: string;
};

/** Selects something, such as a row of a table. */
export function Checkbox({ label, ...props }: CheckboxProps) {
  return (
    <span className="relative inline-flex size-6 shrink-0">
      <input
        type="checkbox"
        aria-label={label}
        className="peer size-full cursor-pointer appearance-none rounded-segment border border-input bg-card checked:border-foreground checked:bg-foreground"
        {...props}
      />
      <Check
        aria-hidden
        className="pointer-events-none absolute inset-0 m-auto hidden size-4 text-background peer-checked:block"
        strokeWidth={3}
      />
    </span>
  );
}
