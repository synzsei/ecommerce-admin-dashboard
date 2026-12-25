"use client";

import { useEffect, useRef } from "react";
import { StatusDot } from "./status-dot";

export type ChangeResult = {
  text: string;
  isProblem: boolean;
  /**
   * Leaves the focus alone, for a change that takes so long that people go on with something else.
   * Whoever shows it then has to tell screen readers in another way.
   */
  isQuiet?: boolean;
};

/**
 * Says how a change went. Takes the focus each time there is a new result, because the button that
 * was pressed may be gone.
 */
export function ChangeMessage({ result }: { result: ChangeResult | undefined }) {
  const messageRef = useRef<HTMLParagraphElement>(null);
  const announced = useRef(result);
  useEffect(() => {
    if (result === announced.current) return;
    announced.current = result;
    if (!result?.isQuiet) messageRef.current?.focus();
  }, [result]);

  if (!result) return null;
  return (
    <p ref={messageRef} tabIndex={-1} className="flex items-center gap-2 wrap-anywhere">
      <StatusDot tone={result.isProblem ? "error" : "success"} />
      {result.text}
    </p>
  );
}
