import { z } from "zod";

export const storeNameInput = z.string().trim().min(1, "Enter the Store's name.");
