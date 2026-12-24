import { inputStyle } from "./text-field";

type TextAreaFieldProps = Omit<React.ComponentProps<"textarea">, "className"> & { label: string };

/** A labelled input for several lines. */
export function TextAreaField({ label, rows = 3, ...props }: TextAreaFieldProps) {
  return (
    <label className="flex flex-col gap-1.5 font-medium">
      {label}
      <textarea rows={rows} className={inputStyle} {...props} />
    </label>
  );
}
