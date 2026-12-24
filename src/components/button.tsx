import clsx from "clsx";

const variants = {
  primary: "surface-primary hover:not-disabled:brightness-95",
  secondary: "border border-input bg-card text-foreground hover:not-disabled:bg-muted",
};

export type ButtonVariant = keyof typeof variants;

/** The look of a button, for links that should have it too. */
export function buttonStyle(variant: ButtonVariant = "primary") {
  return clsx(
    "inline-flex min-h-11 items-center justify-center gap-2 rounded-control px-5 py-2 font-medium disabled:opacity-60",
    variants[variant],
  );
}

type ButtonProps = Omit<React.ComponentProps<"button">, "className"> & { variant?: ButtonVariant };

export function Button({ variant, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonStyle(variant)} {...props} />;
}
