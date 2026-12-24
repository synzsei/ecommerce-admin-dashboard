/** The Theme Presets, by the names globals.css gives their colors. */
export const themePresets = [
  "lime",
  "ocean",
  "violet",
  "tangerine",
  "rose",
  "amber",
  "mono",
] as const;
export type ThemePreset = (typeof themePresets)[number];

export const presetNames: Record<ThemePreset, string> = {
  lime: "Lime",
  ocean: "Ocean",
  violet: "Violet",
  tangerine: "Tangerine",
  rose: "Rose",
  amber: "Amber",
  mono: "Mono",
};

/** The steps of the Corner Radius, from sharp to soft. globals.css gives their sizes. */
export const cornerRadii = ["square", "subtle", "medium", "large", "extra-round"] as const;
export type CornerRadius = (typeof cornerRadii)[number];

export const radiusNames: Record<CornerRadius, string> = {
  square: "Square",
  subtle: "Subtle",
  medium: "Medium",
  large: "Large",
  "extra-round": "Extra round",
};

/** Light or dark. "device" follows the device. */
export const modes = ["light", "dark", "device"] as const;
export type Mode = (typeof modes)[number];

/** What new Staff Members start with. The mode is not part of it: that follows their device. */
export type DefaultAppearance = { preset: ThemePreset; radius: CornerRadius };

/** How the dashboard looks to one Staff Member. */
export type Appearance = DefaultAppearance & { mode: Mode };

/** Applies until the Owner sets the Store's own default, and to pages seen before signing in. */
export const initialAppearance: Appearance = {
  preset: "lime",
  radius: "extra-round",
  mode: "device",
};
