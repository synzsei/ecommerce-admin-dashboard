import { formatCount } from "@/operations/quantity";

/** How many there are of a Variant, and whether that is Low Stock. */
export function StockCount({ stock, isLow }: { stock: number; isLow: boolean }) {
  return (
    <span className="tabular-nums">
      {isLow && (
        <>
          <span className="mr-2 inline-block rounded-control bg-warning-soft px-3 py-1 font-sans text-base font-medium whitespace-nowrap text-warning">
            Low Stock
          </span>
        </>
      )}
      {formatCount(stock)}
    </span>
  );
}
