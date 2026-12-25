import { symmetricEncrypt } from "better-auth/crypto";
import type { Clock, EmailSender, ImageStorage } from "@/operations/dependencies";
import { testSecret } from "./secret";

export function createClock(start = new Date("2026-03-10T09:00:00Z")) {
  let current = start;
  return {
    now: () => current,
    set(moment: Date) {
      current = moment;
    },
  } satisfies Clock & Record<string, unknown>;
}

export function createInbox() {
  const messages: Parameters<EmailSender["send"]>[0][] = [];
  return {
    messages,
    async send(email) {
      messages.push(email);
    },
  } satisfies EmailSender & Record<string, unknown>;
}

export function createImageStorage() {
  const images = new Map<string, Parameters<ImageStorage["save"]>[0]>();
  let saved = 0;
  return {
    images,
    async save(image) {
      // Counted apart from what is left, so that no address is ever used again.
      const url = `https://images.test/${++saved}`;
      images.set(url, image);
      return { url };
    },
    async remove(urls) {
      for (const url of urls) images.delete(url);
    },
  } satisfies ImageStorage & Record<string, unknown>;
}

/** Every stand-in. Only the database and the encryption are real. */
export function createStandIns() {
  return {
    clock: createClock(),
    email: createInbox(),
    images: createImageStorage(),
    encrypt: (text: string) => symmetricEncrypt({ key: testSecret, data: text }),
    addressOf: (path: string) => `https://dashboard.test${path}`,
  };
}
