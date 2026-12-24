type Setting =
  | "DATABASE_URL"
  | "BETTER_AUTH_SECRET"
  | "BETTER_AUTH_URL"
  | "EMAIL_DELIVERY"
  | "EMAIL_FROM"
  | "RESEND_API_KEY"
  | "IMAGE_STORAGE"
  | "IMAGE_FOLDER";

export function requireEnv(name: Setting) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See .env.example.`);
  return value;
}
