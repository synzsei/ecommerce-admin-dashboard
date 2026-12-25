import { expect } from "vitest";
import { ZodError } from "zod";
import { inviteStaffMember, listInvitations } from "@/operations/invitations";
import { changeName, changePhoto, removePhoto } from "@/operations/profile";
import { RefusedError } from "@/operations/refused-error";
import { listStaff } from "@/operations/staff";
import { gif, jpeg, ofSize, png, svg, webp } from "../support/images";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { signIn } from "../support/sign-in";
import { join, setUpFernway } from "../support/store";

test("a new name shows wherever the Staff Member appears", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);
  await inviteStaffMember(dependencies, ada, { email: "cleo@fernway.test", role: "support" });

  await changeName(dependencies, ada, { name: " Ada Lindqvist " });

  expect(await device.findActor()).toMatchObject({ id: ada.id, name: "Ada Lindqvist" });
  const [invitation] = await listInvitations(dependencies, ada);
  expect(invitation).toMatchObject({ invitedBy: "Ada Lindqvist" });
  expect(await listStaff(dependencies, ada)).toMatchObject([{ name: "Ada Lindqvist" }]);
});

test("a blank name is refused", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);

  await expect(changeName(dependencies, ada, { name: " " })).rejects.toThrow(ZodError);

  expect(await device.findActor()).toMatchObject({ name: "Ada Park" });
});

test.for([
  { bytes: jpeg, contentType: "image/jpeg" },
  { bytes: png, contentType: "image/png" },
  { bytes: webp, contentType: "image/webp" },
])("a photo of type $contentType shows on the Staff Member", async (photo, { dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);
  expect(await device.findActor()).toMatchObject({ image: null });

  await changePhoto(dependencies, ada, photo.bytes);

  const { image } = (await device.findActor())!;
  expect(dependencies.images.images.get(image!)).toEqual(photo);
  expect(await listStaff(dependencies, ada)).toMatchObject([{ image }]);
});

test("replacing or removing a photo removes the old file, and nobody else's", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  const cleo = await join(dependencies, ada, "support");
  const device = await signIn(dependencies, owner);
  const files = () => [...dependencies.images.images.values()].map(({ bytes }) => bytes);
  await changePhoto(dependencies, cleo, webp);
  await changePhoto(dependencies, ada, jpeg);

  await changePhoto(dependencies, ada, png);
  expect(files()).toEqual([webp, png]);

  await removePhoto(dependencies, ada);
  expect(files()).toEqual([webp]);
  expect(await device.findActor()).toMatchObject({ image: null });

  await removePhoto(dependencies, ada);
  expect(files()).toEqual([webp]);
});

test("two photos chosen at the same moment leave one file", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);

  await Promise.all([
    changePhoto(dependencies, ada, jpeg),
    changePhoto(dependencies, ada, png),
    changePhoto(dependencies, ada, webp),
  ]);

  const { image } = (await device.findActor())!;
  expect([...dependencies.images.images.keys()]).toEqual([image]);
});

test.for([
  { problem: "a GIF", bytes: gif, reason: /JPEG, PNG or WebP/ },
  { problem: "an SVG, which can carry a script", bytes: svg, reason: /JPEG, PNG or WebP/ },
  { problem: "an empty file", bytes: new Uint8Array(), reason: /JPEG, PNG or WebP/ },
  { problem: "more than 4 MB", bytes: ofSize(4 * 1024 * 1024 + 1), reason: /at most 4 MB/ },
])("a photo is refused when it is $problem", async ({ bytes, reason }, { dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);
  await changePhoto(dependencies, ada, jpeg);
  const before = await device.findActor();

  const changing = changePhoto(dependencies, ada, bytes);

  await expect(changing).rejects.toThrow(RefusedError);
  await expect(changing).rejects.toThrow(reason);
  expect(await device.findActor()).toEqual(before);
  expect(dependencies.images.images.size).toBe(1);
});

test("a photo of exactly 4 MB is accepted", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);

  await changePhoto(dependencies, ada, ofSize(4 * 1024 * 1024));

  expect(dependencies.images.images.size).toBe(1);
});

test("a photo stays as it was when the old file cannot be removed", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  const device = await signIn(dependencies, owner);
  await changePhoto(dependencies, ada, jpeg);
  const before = (await device.findActor())!;
  const { images } = dependencies;
  const stuck = {
    ...dependencies,
    images: {
      save: images.save,
      remove: (urls: string[]) =>
        urls.includes(before.image!)
          ? Promise.reject(new Error("Not today."))
          : images.remove(urls),
    },
  };

  await expect(changePhoto(stuck, ada, png)).rejects.toThrow("Not today.");
  await expect(removePhoto(stuck, ada)).rejects.toThrow("Not today.");

  expect(await device.findActor()).toEqual(before);
  expect([...images.images.keys()]).toEqual([before.image]);
});
