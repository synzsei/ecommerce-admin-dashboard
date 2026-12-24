"use client";

import { ChoiceGroup } from "@/components/choice-group";
import {
  cornerRadii,
  themePresets,
  type CornerRadius,
  type ThemePreset,
} from "@/operations/appearance";

const presetLabels: Record<ThemePreset, string> = {
  lime: "Lime",
  ocean: "Ocean",
  violet: "Violet",
  tangerine: "Tangerine",
  rose: "Rose",
  amber: "Amber",
  mono: "Mono",
};

const radiusLabels: Record<CornerRadius, string> = {
  square: "Square",
  subtle: "Subtle",
  medium: "Medium",
  large: "Large",
  "extra-round": "Extra round",
};

type LookChoiceProps<Value> = {
  label: string;
  isLabelHidden?: boolean;
  value: Value;
  onChange: (value: Value) => void;
};

export function ThemePresetChoice(props: LookChoiceProps<ThemePreset>) {
  return (
    <ChoiceGroup
      {...props}
      choices={themePresets.map((preset) => ({
        value: preset,
        label: presetLabels[preset],
        // The attribute gives what is inside it the colors of that Theme Preset.
        sample: (
          <span
            data-preset={preset}
            className="flex size-7 items-center justify-center rounded-full bg-background"
          >
            <span className="size-4 rounded-full bg-primary" />
          </span>
        ),
      }))}
    />
  );
}

export function CornerRadiusChoice(props: LookChoiceProps<CornerRadius>) {
  return (
    <ChoiceGroup
      {...props}
      choices={cornerRadii.map((radius) => ({
        value: radius,
        label: radiusLabels[radius],
        sample: (
          <span className="size-6 overflow-hidden">
            <span
              data-radius={radius}
              className="block size-12 rounded-menu border-3 border-foreground"
            />
          </span>
        ),
      }))}
    />
  );
}
