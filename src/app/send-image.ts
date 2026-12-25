import { describeSizeProblem } from "@/operations/image-input";
import type { Outcome } from "./outcome";

/** Sends an image file to a Server Action, which gets its content with readImageForm. */
export async function sendImage(file: File, action: (form: FormData) => Promise<Outcome>) {
  // Before sending it, because the server cuts off anything much larger without a word.
  const problem = describeSizeProblem(file.size);
  if (problem) return { problem };
  const form = new FormData();
  form.set("image", file);
  return action(form);
}
