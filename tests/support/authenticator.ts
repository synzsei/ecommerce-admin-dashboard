import { URI } from "otpauth";

/** What an authenticator app shows at this moment, once it has scanned the code with this address. */
export function readCode(uri: string, at: Date) {
  return URI.parse(uri).generate({ timestamp: at.getTime() });
}

/** The address for a key that is typed over instead, with or without the spaces it is shown with. */
export function uriOf(key: string) {
  return `otpauth://totp/Dashboard?secret=${key.replaceAll(" ", "")}`;
}
