/** An icon in the rail. Give it an aria-label, and the same words in a RailTip. */
export const railItemStyle =
  "group relative flex size-12 items-center justify-center rounded-control hover:not-aria-[current]:bg-ink-foreground/15";

/** Shows what an icon in the rail is for while it is pointed at or has focus. */
export function RailTip({ children }: { children: string }) {
  return (
    <span
      aria-hidden
      className="surface-ink pointer-events-none absolute left-full ml-4 hidden rounded-control px-4 py-2 whitespace-nowrap md:group-hover:block md:group-focus-visible:block md:group-data-[state=open]:hidden"
    >
      {children}
    </span>
  );
}
