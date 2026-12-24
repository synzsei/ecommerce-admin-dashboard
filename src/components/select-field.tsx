import clsx from "clsx";
import { ChevronDown } from "lucide-react";
import { inputStyle } from "./text-field";

type SelectFieldProps = Omit<React.ComponentProps<"select">, "className"> & { label: string };

/** A labelled choice from a list that may be long. Its options go inside. */
export function SelectField({ label, ...props }: SelectFieldProps) {
  return (
    <label className="flex min-w-0 flex-col gap-1.5 font-medium">
      {label}
      <span className="relative">
        {/* The browser's own arrow would sit in the rounded corner. */}
        <select className={clsx(inputStyle, "appearance-none truncate pr-11")} {...props} />
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-4 my-auto size-5"
        />
      </span>
    </label>
  );
}
