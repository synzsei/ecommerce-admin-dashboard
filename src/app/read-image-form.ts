/** The content of the file that an ImageForm sent, or nothing if there is none. */
export async function readImageForm(form: FormData) {
  const file = form.get("image");
  return new Uint8Array(file instanceof File ? await file.arrayBuffer() : []);
}
