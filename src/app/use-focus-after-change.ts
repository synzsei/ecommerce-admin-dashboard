"use client";

import { useEffect, useRef } from "react";

/** Moves the focus to what a change has just added or moved, by its id, once it is there. */
export function useFocusAfterChange() {
  const target = useRef<string>(undefined);
  useEffect(() => {
    if (!target.current) return;
    document.getElementById(target.current)?.focus();
    target.current = undefined;
  });
  return (id: string) => {
    target.current = id;
  };
}
