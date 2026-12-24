/** How light a color is, from 0 to 1, as WCAG defines it. Takes what getComputedStyle returns. */
export function luminance(color: string) {
  const plain = /^rgb\((\S+), (\S+), (\S+)\)$/.exec(color)?.slice(1);
  // How browsers write a color that comes from color-mix().
  const mixed = /^color\(srgb (\S+) (\S+) (\S+)\)$/.exec(color)?.slice(1);
  const shares = plain?.map((channel) => Number(channel) / 255) ?? mixed?.map(Number);
  if (!shares) throw new Error(`Expected an opaque color, but found ${color}.`);
  const [red, green, blue] = shares.map((share) => {
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

export function contrast(one: string, other: string) {
  const [darker, lighter] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (lighter! + 0.05) / (darker! + 0.05);
}
