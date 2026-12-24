import clsx from "clsx";
import Image from "next/image";

/** In pixels, for choosing how large an image to load. */
const sizes = {
  small: { pixels: 48, className: "size-12 p-2" },
  large: { pixels: 112, className: "size-28 p-3" },
};

/**
 * The Store's logo, whole, whatever its shape. It sits on the accent, which is bright in both modes,
 * because most logos are dark. Decoration: show or announce the Store's name next to it.
 */
export function StoreLogo({ logo, size = "small" }: { logo: string; size?: keyof typeof sizes }) {
  const { pixels, className } = sizes[size];
  return (
    <Image
      src={logo}
      alt=""
      width={pixels}
      height={pixels}
      // Images from a folder are for working locally, and need a session to be seen.
      unoptimized={logo.startsWith("/")}
      className={clsx("surface-primary shrink-0 rounded-control object-contain", className)}
    />
  );
}
