import clsx from "clsx";

const tones = {
  success: "bg-success",
  warning: "bg-warning",
  error: "bg-error",
  neutral: "bg-muted-foreground",
};

/** Goes in front of a status. Decoration: the words next to it say what it means. */
export function StatusDot({ tone }: { tone: keyof typeof tones }) {
  return (
    <span
      aria-hidden
      data-dot
      className={clsx("inline-block size-2.5 shrink-0 rounded-full", tones[tone])}
    />
  );
}
