import { readFromFolder } from "@/server/images";

/** Serves the images that are kept in a folder. Those in Vercel Blob have an address there. */
export async function GET(_request: Request, { params }: RouteContext<"/images/[name]">) {
  const image = await readFromFolder((await params).name);
  if (!image) return new Response(null, { status: 404 });
  return new Response(image.bytes, {
    headers: {
      "content-type": image.contentType,
      "x-content-type-options": "nosniff",
      // A name is never used for another image.
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
