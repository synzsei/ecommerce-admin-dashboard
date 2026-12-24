import type { EmailSender } from "@/operations/dependencies";
import { requireEnv } from "./env";

type Send = EmailSender["send"];

/** Sends through Resend (https://resend.com/docs/api-reference/emails/send-email). */
const sendWithResend: Send = async ({ to, subject, text }) => {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${requireEnv("RESEND_API_KEY")}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ from: requireEnv("EMAIL_FROM"), to: [to], subject, text }),
    // An operation may be waiting for this with a transaction open.
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Resend refused an email with ${response.status}: ${await response.text()}`);
  }
};

/** Writes the email to the terminal, links included, for working on the dashboard locally. */
const writeToLog: Send = async ({ to, subject, text }) => {
  console.log(`\nEmail to ${to}\nSubject: ${subject}\n\n${text}\n`);
};

const deliveries: Record<string, Send> = { resend: sendWithResend, log: writeToLog };

/** Sends an email the way EMAIL_DELIVERY says. */
export const sendEmail: Send = async (email) => {
  const send = deliveries[requireEnv("EMAIL_DELIVERY")];
  if (!send) throw new Error("EMAIL_DELIVERY must be resend or log. See .env.example.");
  await send(email);
};
