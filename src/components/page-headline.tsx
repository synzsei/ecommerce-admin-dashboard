import clsx from "clsx";
import type { LucideIcon } from "lucide-react";

/** The large opening line of a page. Set IconPills between its words. */
export function PageHeadline({ children }: { children: React.ReactNode }) {
  return (
    <h1 className="max-w-[18ch] text-balance font-display text-headline font-medium wrap-break-word">
      {children}
    </h1>
  );
}

const tones = { primary: "surface-primary", inverse: "surface-inverse" };

type IconPillProps = { icon: LucideIcon; tone?: keyof typeof tones };

/** An icon set into a headline like a word. It is decoration, so screen readers skip it. */
export function IconPill({ icon: Icon, tone = "primary" }: IconPillProps) {
  return (
    <span
      aria-hidden
      className={clsx(
        "inline-flex h-[0.78em] w-[1.35em] items-center justify-center rounded-control align-[0.12em]",
        tones[tone],
      )}
    >
      <Icon className="size-[0.46em]" strokeWidth={2} />
    </span>
  );
}
