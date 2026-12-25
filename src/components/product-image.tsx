import clsx from "clsx";
import { ImageIcon } from "lucide-react";
import { StoredImage } from "./stored-image";

const sizes = {
  small: { pixels: 48, className: "size-12 rounded-menu-item", iconClassName: "size-5" },
  large: { pixels: 320, className: "aspect-square w-full rounded-menu", iconClassName: "size-10" },
};

type ProductImageProps = {
  /** Without one, a placeholder takes its place. */
  src: string | null | undefined;
  /** For screen readers. Leave it out where the name next to it says enough. */
  description?: string;
  size?: keyof typeof sizes;
};

/** An image of a Product or Variant, cut to a square. */
export function ProductImage({ src, description, size = "small" }: ProductImageProps) {
  const { pixels, className, iconClassName } = sizes[size];
  if (src) {
    return (
      <StoredImage
        src={src}
        alt={description}
        pixels={pixels}
        className={clsx("shrink-0 bg-muted object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={clsx(
        "inline-flex shrink-0 items-center justify-center bg-muted text-muted-foreground",
        className,
      )}
    >
      <ImageIcon className={iconClassName} />
    </span>
  );
}
