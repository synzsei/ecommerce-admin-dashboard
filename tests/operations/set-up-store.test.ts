import { expect } from "vitest";
import { ZodError } from "zod";
import { getStore } from "@/operations/get-store";
import { setUpStore } from "@/operations/set-up-store";
import { test } from "../support/operations";

const fernway = {
  storeName: "Fernway",
  owner: { name: "Ada Park", email: "ada@fernway.test", password: "correct horse battery" },
};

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
  expect(await getStore(dependencies, result.owner)).toEqual({ name: "Fernway" });
});

const intruder = {
  storeName: "Not Fernway",
  owner: { name: "Bo Reyes", email: "bo@fernway.test", password: "another long password" },
};

test("setting up again changes nothing", async ({ dependencies }) => {
  const first = await setUpStore(dependencies, fernway);
  if (!first.created) throw new Error("Expected the Store to be created");

  expect(await setUpStore(dependencies, intruder)).toEqual({ created: false });
  expect(await getStore(dependencies, first.owner)).toEqual({ name: "Fernway" });
});

test("setting up twice at the same moment creates one Store", async ({ dependencies }) => {
  const results = await Promise.all([
    setUpStore(dependencies, fernway),
    setUpStore(dependencies, intruder),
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
