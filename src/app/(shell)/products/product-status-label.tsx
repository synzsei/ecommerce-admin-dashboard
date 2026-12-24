import { StatusDot } from "@/components/status-dot";
import { productStatusNames, type ProductStatus } from "@/operations/product-status";

const tones = { draft: "warning", active: "success", archived: "neutral" } as const;

export function ProductStatusLabel({ status }: { status: ProductStatus }) {
  return (
    <span className="inline-flex items-center gap-2">
      <StatusDot tone={tones[status]} />
      {productStatusNames[status]}
    </span>
  );
}
