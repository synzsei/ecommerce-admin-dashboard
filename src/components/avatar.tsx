import clsx from "clsx";
import Image from "next/image";

/** In pixels, for choosing how large an image to load. */
const sizes = {
  small: { pixels: 36, className: "size-9 text-sm" },
  large: { pixels: 112, className: "size-28 font-display text-4xl" },
};

type AvatarProps = { name: string; image: string | null; size?: keyof typeof sizes };

/**
 * Stands for a Staff Member: their photo, or else their initials. Decoration: show or announce the
 * name next to it.
 */
export function Avatar({ name, image, size = "small" }: AvatarProps) {
  const { pixels, className } = sizes[size];
  if (image) {
    return (
      <Image
        src={image}
        alt=""
        width={pixels}
        height={pixels}
        // Images from a folder are for working locally, and need a session to be seen.
        unoptimized={image.startsWith("/")}
        className={clsx("shrink-0 rounded-full object-cover", className)}
      />
    );
  }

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
      className={clsx(
        "before:content-[attr(data-initials)] surface-primary inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
        className,
      )}
    />
  );
}
