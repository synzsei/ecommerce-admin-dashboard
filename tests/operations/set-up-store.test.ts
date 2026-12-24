import { expect } from "vitest";
import { ZodError } from "zod";
import { getStore } from "@/operations/get-store";
import { isStoreSetUp, setUpStore } from "@/operations/set-up-store";
import { test } from "../support/operations";
import { latecomer, owner } from "../support/people";

const fernway = { storeName: "Fernway", owner };

test("setting up creates the Store and its first Owner, who can see the Store", async ({
  dependencies,
}) => {
  const result = await setUpStore(dependencies, fernway);

  if (!result.created) throw new Error("Expected the Store to be created");
  expect(result.owner).toMatchObject({
    name: "Ada Park",
    email: "ada@fernway.test",
    role: "owner",
  });
  expect(await getStore(dependencies, result.owner)).toMatchObject({ name: "Fernway" });
});

test("setting up again changes nothing", async ({ dependencies }) => {
  const first = await setUpStore(dependencies, fernway);
  if (!first.created) throw new Error("Expected the Store to be created");

  expect(await setUpStore(dependencies, { storeName: "Not Fernway", owner: latecomer })).toEqual({
    created: false,
  });
  expect(await getStore(dependencies, first.owner)).toMatchObject({ name: "Fernway" });
});

test("setting up twice at the same moment creates one Store", async ({ dependencies }) => {
  const results = await Promise.all([
    setUpStore(dependencies, fernway),
    setUpStore(dependencies, { storeName: "Not Fernway", owner: latecomer }),
  ]);

  expect(results.map((result) => result.created).sort()).toEqual([false, true]);
});

test("the Owner's email is kept in lowercase, as sign-in expects", async ({ dependencies }) => {
  const result = await setUpStore(dependencies, {
    ...fernway,
    owner: { ...fernway.owner, email: " Ada@Fernway.test " },
  });

  expect(result).toMatchObject({ owner: { email: "ada@fernway.test" } });
});

test.for([
  { problem: "a blank Store name", input: { ...fernway, storeName: "  " } },
  {
    problem: "a blank Owner name",
    input: { ...fernway, owner: { ...fernway.owner, name: "" } },
  },
  {
    problem: "a malformed email",
    input: { ...fernway, owner: { ...fernway.owner, email: "ada" } },
  },
  {
    problem: "a password under 8 characters",
    input: { ...fernway, owner: { ...fernway.owner, password: "1234567" } },
  },
  {
    problem: "a password over 128 characters, which sign-in would refuse",
    input: { ...fernway, owner: { ...fernway.owner, password: "x".repeat(129) } },
  },
])("setting up refuses $problem and can then be retried", async ({ input }, { dependencies }) => {
  await expect(setUpStore(dependencies, input)).rejects.toThrow(ZodError);

  expect(await setUpStore(dependencies, fernway)).toMatchObject({ created: true });
});

test("it can be known beforehand whether the Store is set up", async ({ dependencies }) => {
  expect(await isStoreSetUp(dependencies)).toBe(false);

  await setUpStore(dependencies, fernway);

  expect(await isStoreSetUp(dependencies)).toBe(true);
});
