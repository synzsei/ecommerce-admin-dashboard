import { randomBytes, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Secret, TOTP } from "otpauth";
import { z } from "zod";
import type { Dependencies } from "./dependencies";
import { readStore } from "./get-store";
import { RefusedError } from "./refused-error";
import { lockPassword, requirePassword } from "./set-password";
import type { StaffMember } from "./staff-member";
import type { Database, Transaction } from "@/server/db/database";
import { staffMember, twoFactor } from "@/server/db/schema";

/*
 * Turning two-factor sign-in on and off. Better Auth asks for the codes when someone signs in, so
 * what is stored here is in its format.
 */

const BACKUP_CODE_COUNT = 10;

const setupInput = z.object({
  /** From startTwoFactorSetup. */
  key: z.string().regex(/^[A-Z2-7]{32}$/),
  /** What the authenticator app shows. Some show it with a space in the middle. */
  code: z.string().transform((code) => code.replaceAll(/\s/g, "")),
  password: z.string(),
});

const passwordOnly = z.object({ password: z.string() });

const isTheirs = (actor: StaffMember) => eq(staffMember.id, actor.id);

async function readIsOn(db: Database | Transaction, actor: StaffMember) {
  const [found] = await db
    .select({ isOn: staffMember.twoFactorEnabled })
    .from(staffMember)
    .where(isTheirs(actor));
  return found?.isOn ?? false;
}

/** Whether signing in asks the acting Staff Member for a code as well as their password. */
export async function isTwoFactorOn({ db }: Dependencies, actor: StaffMember) {
  return readIsOn(db, actor);
}

/**
 * Makes a key for the acting Staff Member's authenticator app, and the address to show it as a QR
 * code. Nothing is saved until they turn two-factor on with a code made from this key.
 */
export async function startTwoFactorSetup({ db }: Dependencies, actor: StaffMember) {
  const { name: storeName } = await readStore(db);
  const secret = new Secret({ size: 20 });
  const uri = new TOTP({ issuer: storeName, label: actor.email, secret }).toString();
  return { key: secret.base32, uri };
}

async function createBackupCodes(encrypt: Dependencies["encrypt"]) {
  const backupCodes = Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const code = randomBytes(5).toString("hex");
    return `${code.slice(0, 5)}-${code.slice(5)}`;
  });
  return { backupCodes, encrypted: await encrypt(JSON.stringify(backupCodes)) };
}

/**
 * From now on, signing in asks for a code. Returns the backup codes, which cannot be read again,
 * for when the acting Staff Member does not have their authenticator app.
 */
export async function turnOnTwoFactor(
  { db, clock, encrypt }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof setupInput>,
) {
  const { key, code, password } = setupInput.parse(input);

  return db.transaction(async (tx) => {
    await lockPassword(tx, actor.id);
    if (await readIsOn(tx, actor)) throw new RefusedError("Two-factor sign-in is already on.");
    await requirePassword(tx, actor.id, password);
    const app = new TOTP({ secret: Secret.fromBase32(key) });
    if (app.validate({ token: code, timestamp: clock.now().getTime(), window: 1 }) === null) {
      throw new RefusedError("That code is not right. Enter the one that your app shows now.");
    }

    const { backupCodes, encrypted } = await createBackupCodes(encrypt);
    await tx.insert(twoFactor).values({
      id: randomUUID(),
      userId: actor.id,
      // How Better Auth marks a key that is not its own.
      secret: await encrypt(`base32:${key}`),
      backupCodes: encrypted,
    });
    await tx
      .update(staffMember)
      .set({ twoFactorEnabled: true, updatedAt: clock.now() })
      .where(isTheirs(actor));
    return { backupCodes };
  });
}

/** Makes new backup codes, which like the first cannot be read again. The old ones stop working. */
export async function replaceBackupCodes(
  { db, encrypt }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof passwordOnly>,
) {
  const { password } = passwordOnly.parse(input);

  return db.transaction(async (tx) => {
    await lockPassword(tx, actor.id);
    if (!(await readIsOn(tx, actor))) throw new RefusedError("Two-factor sign-in is off.");
    await requirePassword(tx, actor.id, password);
    const { backupCodes, encrypted } = await createBackupCodes(encrypt);
    await tx
      .update(twoFactor)
      .set({ backupCodes: encrypted })
      .where(eq(twoFactor.userId, actor.id));
    return { backupCodes };
  });
}

/** From now on, the password is enough. The authenticator app and backup codes stop working. */
export async function turnOffTwoFactor(
  { db, clock }: Dependencies,
  actor: StaffMember,
  input: z.input<typeof passwordOnly>,
) {
  const { password } = passwordOnly.parse(input);

  await db.transaction(async (tx) => {
    await lockPassword(tx, actor.id);
    await requirePassword(tx, actor.id, password);
    await tx.delete(twoFactor).where(eq(twoFactor.userId, actor.id));
    await tx
      .update(staffMember)
      .set({ twoFactorEnabled: false, updatedAt: clock.now() })
      .where(isTheirs(actor));
  });
}
