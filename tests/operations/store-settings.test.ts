import { expect } from "vitest";
import { ZodError } from "zod";
import { currencies, formatMoney } from "@/operations/money";
import { NotAllowedError } from "@/operations/permissions";
import { listActivity } from "@/operations/activity";
import { getStore } from "@/operations/get-store";
import { RefusedError } from "@/operations/refused-error";
import { deactivate } from "@/operations/staff";
import {
  changeLogo,
  changeStoreSettings,
  getStoreSettings,
  removeLogo,
} from "@/operations/store-settings";
import { formatMoment, timeZones } from "@/operations/time-zone";
import { gif, jpeg, png, webp } from "../support/images";
import { test } from "../support/operations";
import { join, setUpFernway } from "../support/store";

test("every setting has a default before anyone opens Store Settings", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  expect(await getStoreSettings(dependencies, ada)).toEqual({
    name: "Fernway",
    logo: null,
    email: null,
    phone: null,
    address: null,
    currency: "USD",
    timeZone: "UTC",
    taxRate: 0,
    shippingFee: 0,
    lowStockThreshold: 5,
    salesTarget: 10_000_00,
    isCurrencyLocked: false,
  });
});

test("only Owners and Admins can open or change Store Settings", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const admin = await join(dependencies, ada, "admin");
  await changeStoreSettings(dependencies, admin, { name: "Fernway Home" });
  expect(await getStoreSettings(dependencies, admin)).toMatchObject({ name: "Fernway Home" });

  for (const role of ["manager", "support"] as const) {
    const actor = await join(dependencies, ada, role);
    await expect(getStoreSettings(dependencies, actor)).rejects.toThrow(NotAllowedError);
    await expect(changeStoreSettings(dependencies, actor, { name: "Mine" })).rejects.toThrow(
      NotAllowedError,
    );
  }
  expect(await getStoreSettings(dependencies, ada)).toMatchObject({ name: "Fernway Home" });
});

test("settings are changed as they are typed, and amounts are held as whole cents", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await changeStoreSettings(dependencies, ada, {
    name: " Fernway Home ",
    email: "Hello@Fernway.test ",
    phone: " +49 (30) 123-456 ",
    address: "1 Fern Way\n10115 Berlin",
    currency: "EUR",
    timeZone: "Europe/Berlin",
    taxRate: "8.875",
    shippingFee: "4.9",
    lowStockThreshold: "12",
    salesTarget: "25000000.29",
  });

  expect(await getStoreSettings(dependencies, ada)).toEqual({
    name: "Fernway Home",
    logo: null,
    email: "hello@fernway.test",
    phone: "+49 (30) 123-456",
    address: "1 Fern Way\n10115 Berlin",
    currency: "EUR",
    timeZone: "Europe/Berlin",
    taxRate: 8875,
    shippingFee: 490,
    lowStockThreshold: 12,
    salesTarget: 2_500_000_029,
    isCurrencyLocked: false,
  });
});

test("what is left out stays as it is, and contact details can be taken away", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await changeStoreSettings(dependencies, ada, {
    email: "hello@fernway.test",
    phone: "555 0100",
    address: "1 Fern Way",
    taxRate: "20",
  });

  await changeStoreSettings(dependencies, ada, { email: "", phone: " ", address: "" });

  expect(await getStoreSettings(dependencies, ada)).toMatchObject({
    name: "Fernway",
    email: null,
    phone: null,
    address: null,
    taxRate: 20_000,
  });
});

test.for([
  { problem: "a blank name", input: { name: " " }, reason: "Enter the Store's name." },
  { problem: "a malformed email", input: { email: "hello" }, reason: /valid email/ },
  { problem: "a phone number of words", input: { phone: "call me" }, reason: /phone number/ },
  { problem: "a phone number without enough digits", input: { phone: "+(1" }, reason: /3 digits/ },
  { problem: "a made-up currency", input: { currency: "ABC" }, reason: /currency/ },
  { problem: "a currency without cents", input: { currency: "JPY" }, reason: /currency/ },
  { problem: "a made-up time zone", input: { timeZone: "Mars/Base" }, reason: /time zone/ },
  { problem: "a negative tax rate", input: { taxRate: "-1" }, reason: /tax rate from 0 to 100/ },
  { problem: "a tax rate above 100%", input: { taxRate: "100.001" }, reason: /from 0 to 100/ },
  { problem: "a tax rate with 4 decimals", input: { taxRate: "8.1234" }, reason: /3 decimals/ },
  { problem: "a blank tax rate", input: { taxRate: "" }, reason: /tax rate/ },
  { problem: "a negative shipping fee", input: { shippingFee: "-5" }, reason: /shipping fee/ },
  { problem: "part of a cent", input: { shippingFee: "5.005" }, reason: /shipping fee/ },
  // It could mean 5 or 500.
  { problem: "a comma in an amount", input: { shippingFee: "5,00" }, reason: /without/ },
  { problem: "an enormous amount", input: { salesTarget: "1000000000" }, reason: /Sales Target/ },
  { problem: "a Sales Target of nothing", input: { salesTarget: "0" }, reason: /above 0/ },
  {
    problem: "a threshold that is not whole",
    input: { lowStockThreshold: "2.5" },
    reason: /whole number/,
  },
  { problem: "a negative threshold", input: { lowStockThreshold: "-1" }, reason: /threshold/ },
])(
  "$problem is refused with the reason, and nothing changes",
  async (example, { dependencies }) => {
    const ada = await setUpFernway(dependencies);
    const before = await getStoreSettings(dependencies, ada);

    const changing = changeStoreSettings(dependencies, ada, {
      address: "1 Fern Way",
      ...example.input,
    });

    const error = await changing.catch((error: unknown) => error);
    expect(error).toBeInstanceOf(ZodError);
    // The first is what a page shows.
    expect((error as ZodError).issues[0]?.message).toMatch(example.reason);
    expect(await getStoreSettings(dependencies, ada)).toEqual(before);
  },
);

test("zero is a fine tax rate, shipping fee and threshold, and 100% the highest tax rate", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await changeStoreSettings(dependencies, ada, { taxRate: "100" });
  expect(await getStoreSettings(dependencies, ada)).toMatchObject({ taxRate: 100_000 });

  const nothing = { taxRate: "0", shippingFee: "0.00", lowStockThreshold: "0" };
  await changeStoreSettings(dependencies, ada, nothing);
  expect(await getStoreSettings(dependencies, ada)).toMatchObject({
    taxRate: 0,
    shippingFee: 0,
    lowStockThreshold: 0,
  });
});

test("every Staff Member sees the name, currency and time zone, which everything is shown in", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");

  await changeStoreSettings(dependencies, ada, { currency: "EUR", timeZone: "Europe/Berlin" });

  expect(await getStore(dependencies, support)).toEqual({
    name: "Fernway",
    logo: null,
    currency: "EUR",
    timeZone: "Europe/Berlin",
  });
});

test.for(["030/123456", "+1 555 0100 ext. 12"])(
  "a phone number may be written as %s",
  async (phone, { dependencies }) => {
    const ada = await setUpFernway(dependencies);

    await changeStoreSettings(dependencies, ada, { phone });

    expect(await getStoreSettings(dependencies, ada)).toMatchObject({ phone });
  },
);

test("the lines of an address are kept, however the browser sends them", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await changeStoreSettings(dependencies, ada, { address: "1 Fern Way\r\n10115 Berlin" });

  expect(await getStoreSettings(dependencies, ada)).toMatchObject({
    address: "1 Fern Way\n10115 Berlin",
  });
});

test.for(currencies)("an amount in %s is shown to the cent", (currency) => {
  expect(formatMoney(1205, currency)).toContain("12.05");
});

test("a moment is shown as the clocks in the time zone had it", () => {
  const moment = new Date("2026-03-10T23:30:00Z");

  // Before the minute there may be a space that does not break.
  expect(formatMoment(moment, "UTC")).toMatch(/^Mar 10, 2026, 11:30\sPM$/);
  expect(formatMoment(moment, "Asia/Singapore")).toMatch(/^Mar 11, 2026, 7:30\sAM$/);
});

test("the database knows every time zone there is to choose", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  // Under today's names, not those that Node.js still lists.
  expect(timeZones).toEqual(expect.arrayContaining(["UTC", "Asia/Kolkata", "Europe/Kyiv"]));
  expect(timeZones).not.toContain("Asia/Calcutta");

  for (const timeZone of timeZones) {
    await changeStoreSettings(dependencies, ada, { timeZone });
    await listActivity(dependencies, ada, { from: "2026-03-10", to: "2026-03-10" });
  }
}, 30_000);

test("two changes at the same moment are both kept and recorded as they came", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);

  await Promise.all([
    changeStoreSettings(dependencies, ada, { taxRate: "10", phone: "555 0100" }),
    changeStoreSettings(dependencies, ada, { taxRate: "20", address: "1 Fern Way" }),
  ]);

  const saved = await getStoreSettings(dependencies, ada);
  expect(saved).toMatchObject({ phone: "555 0100", address: "1 Fern Way" });
  const { entries } = await listActivity(dependencies, ada);
  const rates = entries
    .map(({ description }) => /tax rate from (\S+) to (\S+)/.exec(description)?.slice(1))
    .filter((rate) => rate !== undefined);
  // The later one starts from what the earlier one left.
  expect(rates).toHaveLength(2);
  expect(rates[1]?.[0]).toBe("0%");
  expect(rates[0]?.[0]).toBe(rates[1]?.[1]);
  expect(rates[0]?.[1]).toBe(`${saved.taxRate / 1000}%`);
});

test("everyone sees the logo, and the file of the one before is removed", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const support = await join(dependencies, ada, "support");
  const files = () => [...dependencies.images.images.values()].map(({ bytes }) => bytes);

  await changeLogo(dependencies, ada, webp);
  await changeLogo(dependencies, ada, png);
  const { logo } = await getStore(dependencies, support);
  expect(dependencies.images.images.get(logo!)).toEqual({ contentType: "image/png", bytes: png });
  expect(files()).toEqual([png]);

  await removeLogo(dependencies, ada);
  await removeLogo(dependencies, ada);
  expect(await getStore(dependencies, support)).toMatchObject({ logo: null });
  expect(files()).toEqual([]);

  const { entries } = await listActivity(dependencies, ada);
  // The last is Cleo joining, and removing a logo that is not there is no change.
  expect(entries.slice(0, -2).map(({ by, description }) => `${by}: ${description}`)).toEqual([
    "Ada Park: Removed the Store's logo",
    "Ada Park: Changed the Store's logo",
    "Ada Park: Changed the Store's logo",
  ]);
});

test("a logo that is not an image is refused with the reason", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  await changeLogo(dependencies, ada, jpeg);
  const before = await getStore(dependencies, ada);

  const changing = changeLogo(dependencies, ada, gif);

  await expect(changing).rejects.toThrow(RefusedError);
  await expect(changing).rejects.toThrow(/JPEG, PNG or WebP/);
  expect(await getStore(dependencies, ada)).toEqual(before);
});

test("only Owners and Admins can change the logo, and no file is left when refused", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const admin = await join(dependencies, ada, "admin");
  await changeLogo(dependencies, admin, jpeg);
  const before = await getStore(dependencies, ada);

  for (const role of ["manager", "support"] as const) {
    const actor = await join(dependencies, ada, role);
    await expect(changeLogo(dependencies, actor, png)).rejects.toThrow(NotAllowedError);
    await expect(removeLogo(dependencies, actor)).rejects.toThrow(NotAllowedError);
  }
  // As when they lose their access while the file is on its way.
  await deactivate(dependencies, ada, admin.id);
  await expect(changeLogo(dependencies, admin, png)).rejects.toThrow(RefusedError);
  await expect(removeLogo(dependencies, admin)).rejects.toThrow(RefusedError);

  expect(await getStore(dependencies, ada)).toEqual(before);
  expect([...dependencies.images.images.keys()]).toEqual([before.logo]);
});
