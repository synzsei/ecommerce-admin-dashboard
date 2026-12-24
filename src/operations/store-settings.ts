import { z } from "zod";
import { recordActivity, settings, type Setting } from "./activity";
import { decimalInput } from "./decimal-input";
import type { Dependencies } from "./dependencies";
import { amountInput, currencies, formatMoney } from "./money";
import { readImage, type Image } from "./image-input";
import { requirePermission } from "./permissions";
import { replaceImage } from "./replace-image";
import type { StaffMember } from "./staff-member";
import { emailInput } from "./staff-member-input";
import { storeNameInput } from "./store-name-input";
import { describeTimeZone, timeZones } from "./time-zone";
import type { Database, Transaction } from "@/server/db/database";
import { store } from "@/server/db/schema";

/** Text that may be left blank, which is kept as nothing. */
const optional = <Output>(schema: z.ZodType<Output, string>) =>
  z
    .string()
    .trim()
    .transform((text) => text || null)
    .pipe(schema.nullable());

/** As typed into a form. */
const settingsInput = z.object({
  name: storeNameInput,
  email: optional(emailInput),
  phone: optional(
    // Loose, because people write them in many ways, such as "030/123456" or with an extension.
    z.string().regex(/(\d\D*){3}/, "Enter a phone number with at least 3 digits."),
  ),
  // Browsers send the end of a line as two characters.
  address: optional(z.string().transform((lines) => lines.replaceAll("\r\n", "\n"))),
  currency: z.string().pipe(z.enum(currencies, "Choose a currency from the list.")),
  timeZone: z
    .string()
    .refine((name) => timeZones.includes(name), "Choose a time zone from the list."),
  taxRate: decimalInput({
    decimals: 3,
    max: 100_000,
    message: "Enter a tax rate from 0 to 100, with at most 3 decimals, such as 8.25.",
  }),
  shippingFee: amountInput("a shipping fee"),
  lowStockThreshold: decimalInput({
    decimals: 0,
    max: 1_000_000,
    message: "Enter a low-stock threshold that is a whole number from 0 to 1000000.",
  }),
  salesTarget: amountInput("a Sales Target").refine(
    (cents) => cents > 0,
    "Enter a Sales Target above 0.",
  ),
});

const settingsChanges = settingsInput.partial();

export type StoreSettingsInput = z.input<typeof settingsChanges>;

async function readSettings(db: Database | Transaction) {
  const [found] = await db
    .select({
      name: store.name,
      logo: store.logo,
      email: store.email,
      phone: store.phone,
      address: store.address,
      currency: store.currency,
      timeZone: store.timeZone,
      taxRate: store.taxRate,
      shippingFee: store.shippingFee,
      lowStockThreshold: store.lowStockThreshold,
      salesTarget: store.salesTarget,
    })
    .from(store);
  if (!found) throw new Error("The Store has not been set up. Run the setup script first.");
  return found;
}

export type StoreSettings = Awaited<ReturnType<typeof readSettings>>;

/** How the Store works, for whoever may change it. Everyone may see the part that getStore reads. */
export async function getStoreSettings({ db }: Dependencies, actor: StaffMember) {
  requirePermission(actor, "settings:manage");
  return readSettings(db);
}

/** A tax rate as it is typed, such as "8.25". */
export const writeTaxRate = (taxRate: number) => String(taxRate / 1000);

/** For the Activity Log. */
function describe(saved: StoreSettings): Record<Setting, string | null> {
  const { name, email, phone, address, currency } = saved;
  return {
    name,
    email,
    phone,
    address,
    currency,
    timeZone: describeTimeZone(saved.timeZone),
    taxRate: `${writeTaxRate(saved.taxRate)}%`,
    shippingFee: formatMoney(saved.shippingFee, currency),
    lowStockThreshold: String(saved.lowStockThreshold),
    salesTarget: formatMoney(saved.salesTarget, currency),
  };
}

/** Changes how the Store works. What is left out stays as it is. */
export async function changeStoreSettings(
  { db, clock }: Dependencies,
  actor: StaffMember,
  input: StoreSettingsInput,
) {
  requirePermission(actor, "settings:manage");
  const changes = settingsChanges.parse(input);
  await db.transaction(async (tx) => {
    // Locked, so that a simultaneous change waits and is then recorded with what this one left.
    await tx.select({ id: store.id }).from(store).for("update");
    const before = await readSettings(tx);
    const after = { ...before, ...changes };
    const changed = settings.filter((setting) => after[setting] !== before[setting]);
    if (changed.length === 0) return;

    await tx.update(store).set(changes);
    const [from, to] = [describe(before), describe(after)];
    for (const setting of changed) {
      const what = {
        kind: "setting-changed",
        setting,
        from: from[setting],
        to: to[setting],
      } as const;
      await recordActivity({ db: tx, clock }, actor, what);
    }
  });
}

async function setLogo(dependencies: Dependencies, actor: StaffMember, image?: Image) {
  await replaceImage(dependencies, image, async (tx, logo) => {
    const [before] = await tx.select({ logo: store.logo }).from(store).for("update");
    if (!logo && !before?.logo) return null;
    await tx.update(store).set({ logo });
    const kind = logo ? "logo-changed" : "logo-removed";
    await recordActivity({ db: tx, clock: dependencies.clock }, actor, { kind });
    return before?.logo;
  });
}

/** Takes the content of an image file as the Store's logo. */
export async function changeLogo(
  dependencies: Dependencies,
  actor: StaffMember,
  bytes: Uint8Array,
) {
  requirePermission(actor, "settings:manage");
  await setLogo(dependencies, actor, readImage(bytes));
}

export async function removeLogo(dependencies: Dependencies, actor: StaffMember) {
  requirePermission(actor, "settings:manage");
  await setLogo(dependencies, actor);
}
