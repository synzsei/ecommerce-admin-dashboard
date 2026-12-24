import { requireEnv } from "./env";

const { VERCEL_ENV, VERCEL_BRANCH_URL, VERCEL_URL } = process.env;
const isPreview = VERCEL_ENV === "preview";

/**
 * Where the app is reached. A preview's address is only known once Vercel has made it. It comes
 * before BETTER_AUTH_URL, so that a preview's emails do not link to the live site.
 */
export function getAddress() {
  return isPreview && VERCEL_BRANCH_URL
    ? `https://${VERCEL_BRANCH_URL}`
    : requireEnv("BETTER_AUTH_URL");
}

/** A preview also has an address for the one deployment, besides that of its branch. */
export const deploymentAddresses = isPreview && VERCEL_URL ? [`https://${VERCEL_URL}`] : [];
