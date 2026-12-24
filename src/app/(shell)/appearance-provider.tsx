"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from "react";
import type { Appearance } from "@/operations/appearance";
import { saveAppearance } from "./appearance/actions";

type AppearanceControls = {
  /** What is on screen: what was saved, with the preview over it. */
  shown: Appearance;
  hasUnsaved: boolean;
  /** Draws the changes without saving them. */
  preview: (changes: Partial<Appearance>) => void;
  /** Goes back to what was saved. */
  discardPreview: () => void;
  /** Draws the changes at once and saves them. Rejects if that fails, and keeps them as a preview. */
  save: (changes: Partial<Appearance>) => Promise<void>;
};

const AppearanceContext = createContext<AppearanceControls | null>(null);

function without(draft: Partial<Appearance>, saved: Appearance): Partial<Appearance> {
  const entries = Object.entries(draft) as [keyof Appearance, string][];
  return Object.fromEntries(entries.filter(([part, value]) => value !== saved[part]));
}

/** The attributes are data-preset, data-radius and data-mode, as in the root layout. */
function draw(appearance: Appearance) {
  Object.assign(document.documentElement.dataset, appearance);
}

type AppearanceProviderProps = { saved: Appearance; children: React.ReactNode };

/**
 * Lets the pages inside it change how the dashboard looks. The server draws what was saved, so
 * this is the only code that changes the html element, and only after that.
 */
export function AppearanceProvider({ saved, children }: AppearanceProviderProps) {
  const [draft, setDraft] = useState<Partial<Appearance>>({});
  const [previouslySaved, setPreviouslySaved] = useState(saved);
  if (saved !== previouslySaved) {
    // The server drew the page again. What it now has saved is no longer a preview.
    setPreviouslySaved(saved);
    setDraft(without(draft, saved));
  }

  const preview = useCallback(
    (changes: Partial<Appearance>) => setDraft((current) => ({ ...current, ...changes })),
    [],
  );
  const discardPreview = useCallback(() => setDraft({}), []);
  const save = useCallback(
    async (changes: Partial<Appearance>) => {
      preview(changes);
      await saveAppearance(changes);
    },
    [preview],
  );

  const controls = useMemo(
    () => ({
      shown: { ...saved, ...draft },
      hasUnsaved: Object.keys(without(draft, saved)).length > 0,
      preview,
      discardPreview,
      save,
    }),
    [saved, draft, preview, discardPreview, save],
  );

  // Before the browser paints, so no other look is seen in between.
  useLayoutEffect(() => {
    draw(controls.shown);
    // Signing out leaves the page without this provider, but on the same html element. React
    // takes that to look as saved, and only changes what the next page has different.
    return () => draw(saved);
  }, [controls.shown, saved]);

  return <AppearanceContext value={controls}>{children}</AppearanceContext>;
}

export function useAppearance() {
  const controls = useContext(AppearanceContext);
  if (!controls) throw new Error("useAppearance only works inside an AppearanceProvider.");
  return controls;
}
