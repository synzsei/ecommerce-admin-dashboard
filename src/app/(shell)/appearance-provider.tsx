"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from "react";
import type { Appearance } from "@/operations/appearance";
import { saveAppearance } from "./appearance/actions";

type Changes = Partial<Appearance>;

type AppearanceControls = {
  /** What is on screen: what was saved, over it what is being saved, and over that the preview. */
  shown: Appearance;
  /** Whether the preview has anything that is neither saved nor being saved. */
  hasUnsaved: boolean;
  /** Draws the changes without saving them. */
  preview: (changes: Changes) => void;
  /** Goes back to what was saved, or is being saved. */
  discardPreview: () => void;
  /** Draws the changes at once and saves them. If that fails, it stops drawing them and rejects. */
  save: (changes: Changes) => Promise<void>;
};

const AppearanceContext = createContext<AppearanceControls | null>(null);

/** The changes without those for which the test holds. */
function drop(changes: Changes, test: (part: keyof Appearance) => boolean): Changes {
  const entries = Object.entries(changes) as [keyof Appearance, string][];
  return Object.fromEntries(entries.filter(([part]) => !test(part)));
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
  const [previewed, setPreviewed] = useState<Changes>({});
  // Apart from the preview, because leaving the page discards that but not what is on its way.
  const [beingSaved, setBeingSaved] = useState<Changes>({});
  const [previouslySaved, setPreviouslySaved] = useState(saved);
  if (saved !== previouslySaved) {
    // The server drew the page again, so what it now has saved is neither of the two any more.
    setPreviouslySaved(saved);
    setPreviewed(drop(previewed, (part) => previewed[part] === saved[part]));
    setBeingSaved(drop(beingSaved, (part) => beingSaved[part] === saved[part]));
  }

  const preview = useCallback(
    (changes: Changes) => setPreviewed((current) => ({ ...current, ...changes })),
    [],
  );
  const discardPreview = useCallback(() => setPreviewed({}), []);
  const save = useCallback(async (changes: Changes) => {
    // Replaces a preview of something else, as when a mode is chosen in the rail.
    setPreviewed((current) =>
      drop(current, (part) => part in changes && current[part] !== changes[part]),
    );
    setBeingSaved((current) => ({ ...current, ...changes }));
    try {
      await saveAppearance(changes);
    } catch (error) {
      // Only what no later save has replaced.
      setBeingSaved((current) => drop(current, (part) => current[part] === changes[part]));
      throw error;
    }
  }, []);

  const controls = useMemo(() => {
    const kept = { ...saved, ...beingSaved };
    return {
      shown: { ...kept, ...previewed },
      hasUnsaved: Object.keys(drop(previewed, (part) => previewed[part] === kept[part])).length > 0,
      preview,
      discardPreview,
      save,
    };
  }, [saved, beingSaved, previewed, preview, discardPreview, save]);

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
