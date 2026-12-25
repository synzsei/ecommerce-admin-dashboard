"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";

type LinkChanges = {
  /** The id of who the Order is for. */
  customer?: string;
  /** What Customers and Variants are searched for. */
  customers?: string;
  variants?: string;
};

/** Changes what the link of the page holds, which leaves everything else on the page as it is. */
export function useOrderLink() {
  const router = useRouter();
  const current = useSearchParams();
  const [isLoading, startTransition] = useTransition();

  /** What is blank is taken out of the link. What is left out stays. */
  function open(changes: LinkChanges) {
    const params = new URLSearchParams(current);
    for (const [name, value] of Object.entries(changes)) {
      if (value) params.set(name, value);
      else params.delete(name);
    }
    const query = params.size > 0 ? `?${params}` : "";
    startTransition(() => router.replace(`/orders/new${query}`, { scroll: false }));
  }

  return { isLoading, open };
}
