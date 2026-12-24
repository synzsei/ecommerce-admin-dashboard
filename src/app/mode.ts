/** Light or dark. "device" follows the device, and is what applies until a choice is made. */
export const modes = ["light", "dark", "device"] as const;
export type Mode = (typeof modes)[number];

/** Kept in a cookie, so the server can draw the first page in the right mode. */
export const MODE_COOKIE = "mode";

export function toMode(value: string | undefined): Mode {
  return modes.find((mode) => mode === value) ?? "device";
}
