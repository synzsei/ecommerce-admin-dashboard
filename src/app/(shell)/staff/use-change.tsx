import { useEffect, useRef, useState, useTransition } from "react";
import { settle, type Outcome } from "@/app/outcome";
import { StatusDot } from "@/components/status-dot";

/** For a list whose buttons each make a change. Show the message above the list. */
export function useChange() {
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ text: string; isProblem: boolean }>();
  const messageRef = useRef<HTMLParagraphElement>(null);

  // The button that was pressed may be gone, so what happened to it takes the focus.
  useEffect(() => messageRef.current?.focus(), [result]);

  /** Makes the change, then says that it is done, or why it is not. */
  function change(work: () => Promise<Outcome>, done: string) {
    startTransition(async () => {
      const { problem } = await settle(work());
      startTransition(() => setResult({ text: problem ?? done, isProblem: Boolean(problem) }));
    });
  }

  const message = result && (
    <p ref={messageRef} tabIndex={-1} className="flex items-center gap-2 wrap-anywhere">
      <StatusDot tone={result.isProblem ? "error" : "success"} />
      {result.text}
    </p>
  );
  return { change, isPending, message };
}
