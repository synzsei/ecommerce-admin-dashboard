"use client";

import { useState, useTransition } from "react";
import type { ChangeResult } from "@/components/change-message";
import { settle, type Outcome } from "./outcome";

/** For making changes with Server Actions, of which a ChangeMessage then says how the last one went. */
export function useChange() {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<ChangeResult>();

  function change(work: () => Promise<Outcome>, done: string, onDone?: () => void) {
    startTransition(async () => {
      const { problem, link } = await settle(work());
      startTransition(() => {
        setResult({ text: problem ?? done, isProblem: Boolean(problem), link });
        if (!problem) onDone?.();
      });
    });
  }

  /** For saying something that another part of the page has done. */
  const tell = (text: string) => setResult({ text, isProblem: false });

  return { isPending, result, change, tell };
}
