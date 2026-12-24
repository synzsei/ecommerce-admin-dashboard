/** The look of anything that is filled in. */
export const inputStyle =
  "min-h-11 w-full rounded-control border border-input bg-card px-4 py-2 font-normal text-foreground placeholder:text-muted-foreground";

type TextFieldProps = Omit<React.ComponentProps<"input">, "className"> & { label: string };

/** A labelled input. */
export function TextField({ label, ...props }: TextFieldProps) {
  return (
    <label className="flex flex-col gap-1.5 font-medium">
      {label}
      <input className={inputStyle} {...props} />
    </label>
  );
}
