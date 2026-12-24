"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/button";
import { BentoGrid, Card } from "@/components/card";
import { ChoiceGroup } from "@/components/choice-group";
import { SaveOutcome, type Saving } from "@/components/save-outcome";
import { modes, type Appearance } from "@/operations/appearance";
import { useAppearance } from "../appearance-provider";
import { modeChoices } from "../mode-choices";
import { CornerRadiusChoice, ThemePresetChoice } from "./look-choices";

/** How the dashboard looks to the acting Staff Member. The page itself is the preview. */
export function AppearanceForm() {
  const { shown, hasUnsaved, preview, discardPreview, save } = useAppearance();
  const [saving, setSaving] = useState<Saving>("not started");

  // Leaving the page without saving undoes the preview.
  useEffect(() => discardPreview, [discardPreview]);

  function choose(changes: Partial<Appearance>) {
    setSaving("not started");
    preview(changes);
  }

  async function submit(event: React.SubmitEvent) {
    event.preventDefault();
    setSaving("under way");
    try {
      await save(shown);
      setSaving("done");
    } catch {
      setSaving("failed");
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <BentoGrid>
        <Card title="Theme Preset" className="sm:col-span-2 lg:row-span-2">
          <p className="text-muted-foreground">
            The accent, cards, backdrop and charts. Success, warning and error look the same in all.
          </p>
          <ThemePresetChoice
            label="Theme Preset"
            isLabelHidden
            value={shown.preset}
            onChange={(preset) => choose({ preset })}
          />
        </Card>
        <Card title="Corner Radius" className="sm:col-span-2">
          <CornerRadiusChoice
            label="Corner Radius"
            isLabelHidden
            value={shown.radius}
            onChange={(radius) => choose({ radius })}
          />
        </Card>
        <Card title="Light or dark" className="sm:col-span-2">
          <ChoiceGroup
            label="Light or dark"
            isLabelHidden
            choices={modes.map((mode) => {
              const { label, icon: Icon } = modeChoices[mode];
              return { value: mode, label, sample: <Icon className="size-5" /> };
            })}
            value={shown.mode}
            onChange={(mode) => choose({ mode })}
          />
        </Card>
      </BentoGrid>
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <Button type="submit">Save my look</Button>
        <SaveOutcome
          saving={saving}
          hasUnsaved={hasUnsaved}
          done="Saved. This is your look on every device."
          failed="Your look was not saved. Try again."
        />
      </div>
    </form>
  );
}
