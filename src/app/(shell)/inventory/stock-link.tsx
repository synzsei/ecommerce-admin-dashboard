import Link from "next/link";
import type { VariantStock } from "@/operations/inventory";
import { StockCount } from "./stock-count";

type StockLinkProps = {
  /** Missing for a Variant that someone has only just added. */
  stock: VariantStock | undefined;
  /** Of the Variant, for screen readers. */
  name: string;
};

/** The stock of a Variant, which leads to its history. */
export function StockLink({ stock, name }: StockLinkProps) {
  if (!stock) return null;
  return (
    <Link href={`/inventory/${stock.id}`} className="inline-block py-1 underline">
      <StockCount stock={stock.stock} isLow={stock.isLow} />
      <span className="sr-only"> of {name}</span>
    </Link>
  );
}
