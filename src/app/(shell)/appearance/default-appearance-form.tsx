"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Card } from "@/components/card";
import { SaveOutcome, type Saving } from "@/components/save-outcome";
import type { DefaultAppearance } from "@/operations/appearance";
import { saveDefaultAppearance } from "./actions";
import { CornerRadiusChoice, ThemePresetChoice } from "./look-choices";

/** What new Staff Members start with. Not previewed: the page shows the Owner's own look. */
export function DefaultAppearanceForm({ saved }: { saved: DefaultAppearance }) {
  const [chosen, setChosen] = useState(saved);
  const [saving, setSaving] = useState<Saving>("not started");

  function choose(changes: Partial<DefaultAppearance>) {
    setSaving("not started");
    setChosen({ ...chosen, ...changes });
  }

  async function submit(event: React.SubmitEvent) {
    event.preventDefault();
    setSaving("under way");
    try {
      await saveDefaultAppearance(chosen);
      setSaving("done");
    } catch {
      setSaving("failed");
    }
  }

  return (
    <form onSubmit={submit}>
      <Card title="For new staff">
        <p className="text-muted-foreground">
          What a new Staff Member starts with. Everyone who is already here keeps their own look.
        </p>
        <ThemePresetChoice
          label="Default Theme Preset"
          value={chosen.preset}
          onChange={(preset) => choose({ preset })}
        />
        <CornerRadiusChoice
          label="Default Corner Radius"
          value={chosen.radius}
          onChange={(radius) => choose({ radius })}
        />
        <div className="flex min-h-11 flex-wrap items-center gap-3">
          <Button type="submit" variant="secondary">
            Save for new staff
          </Button>
          <SaveOutcome
            saving={saving}
            hasUnsaved={chosen.preset !== saved.preset || chosen.radius !== saved.radius}
            done="Saved. New Staff Members start with this look."
            failed="The look for new staff was not saved. Try again."
          />
        </div>
      </Card>
    </form>
  );
}
