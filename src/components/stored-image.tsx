import Image from "next/image";

type StoredImageProps = {
  src: string;
  /** In pixels, for choosing how large an image to load. */
  pixels: number;
  className: string;
};

/** An image from image storage, as decoration: show or announce what it is of next to it. */
export function StoredImage({ src, pixels, className }: StoredImageProps) {
  return (
    <Image
      src={src}
      alt=""
      width={pixels}
      height={pixels}
      // Images from a folder are for working locally, and need a session to be seen.
      unoptimized={src.startsWith("/")}
      className={className}
    />
  );
}
