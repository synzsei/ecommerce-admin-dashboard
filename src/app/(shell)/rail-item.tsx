import clsx from "clsx";
import Link from "next/link";

// The smaller size lets seven of them fit into the bottom bar of a phone 360 px wide.
const itemStyle =
  "group relative flex size-11 shrink-0 items-center justify-center rounded-control md:size-12 hover:not-aria-[current]:bg-ink-foreground/15";

/** Shows what an icon in the rail is for while it is pointed at or has focus. */
function RailTip({ children }: { children: string }) {
  return (
    <span
      aria-hidden
      className="surface-ink pointer-events-none absolute left-full ml-4 hidden rounded-control px-4 py-2 whitespace-nowrap md:group-hover:block md:group-focus-visible:block md:group-data-[state=open]:hidden"
    >
      {children}
    </span>
  );
}

type RailLinkProps = { href: string; label: string; isOpen: boolean; children: React.ReactNode };

/** An icon in the rail that leads to a page. */
export function RailLink({ href, label, isOpen, children }: RailLinkProps) {
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={isOpen ? "page" : undefined}
      className={clsx(itemStyle, isOpen && "surface-primary")}
    >
      {children}
      <RailTip>{label}</RailTip>
    </Link>
  );
}

type RailButtonProps = Omit<React.ComponentProps<"button">, "className"> & { label: string };

/** An icon in the rail that opens a menu. */
export function RailButton({ label, children, ...props }: RailButtonProps) {
  return (
    <button type="button" aria-label={label} className={itemStyle} {...props}>
      {children}
      <RailTip>{label}</RailTip>
    </button>
  );
}
