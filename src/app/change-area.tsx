"use client";

import { createContext, useContext } from "react";
import { ChangeMessage } from "@/components/change-message";
import { useChange } from "./use-change";

const ChangeContext = createContext<ReturnType<typeof useChange> | null>(null);

/**
 * Says how the last change to anything inside it went, such as to a row of a table. The message is
 * out here because the row may be gone after the change.
 */
export function ChangeArea({ children }: { children: React.ReactNode }) {
  const changes = useChange();
  return (
    <ChangeContext value={changes}>
      <ChangeMessage result={changes.result} />
      {children}
    </ChangeContext>
  );
}

/** Makes changes of which the ChangeArea around it says how they went. */
export function useChangeArea() {
  const changes = useContext(ChangeContext);
  if (!changes) throw new Error("This only works inside a ChangeArea.");
  return changes;
}
