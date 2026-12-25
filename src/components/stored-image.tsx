import Image from "next/image";

type StoredImageProps = {
  src: string;
  /** What it shows. Without it, the image is decoration: say what it is of next to it. */
  alt?: string;
  /** In pixels, for choosing how large an image to load. */
  pixels: number;
  className: string;
};

/** An image from image storage. */
export function StoredImage({ src, alt = "", pixels, className }: StoredImageProps) {
  return (
    <Image
      src={src}
      alt={alt}
      width={pixels}
      height={pixels}
      // Images from a folder are for working locally, and need a session to be seen.
      unoptimized={src.startsWith("/")}
      className={className}
    />
  );
}
