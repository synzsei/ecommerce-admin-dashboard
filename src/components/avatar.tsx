/** Stands for a Staff Member. Decoration: show or announce the name next to it. */
export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], words.length > 1 ? words.at(-1) : undefined]
    .map((word) => Array.from(word ?? "")[0] ?? "")
    .join("")
    .toUpperCase();

  return (
    // The initials are drawn by CSS: as text, they would clash with the name of a button they are in.
    <span
      aria-hidden
      data-initials={initials}
      className="before:content-[attr(data-initials)] surface-primary inline-flex size-9 items-center justify-center rounded-full text-sm font-semibold"
    />
  );
}
