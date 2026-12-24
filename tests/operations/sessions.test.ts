import { afterEach, expect, vi } from "vitest";
import { endSession, listSessions } from "@/operations/sessions";
import { test } from "../support/operations";
import { owner } from "../support/people";
import { signIn } from "../support/sign-in";
import { join, setUpFernway } from "../support/store";

const laptop =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";
const phone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

const cleo = { email: "support@fernway.test", password: "a long password" };

afterEach(() => {
  vi.useRealTimers();
});

/** Moves the time for sign-in, which has a clock of its own, as well as for operations. */
function setTime(dependencies: { clock: { set(moment: Date): void } }, moment: Date) {
  vi.useFakeTimers({ toFake: ["Date"], now: moment });
  dependencies.clock.set(moment);
}

test("sessions show their device and last use, the one used last first", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  setTime(dependencies, new Date("2026-03-10T08:30:00Z"));
  const onLaptop = await signIn(dependencies, owner, { userAgent: laptop });
  setTime(dependencies, new Date("2026-03-10T09:00:00Z"));
  const onPhone = await signIn(dependencies, owner, { userAgent: phone });

  expect(await listSessions(dependencies, ada)).toEqual([
    {
      id: onPhone.sessionId,
      device: "Safari on iPhone",
      lastUsedAt: new Date("2026-03-10T09:00:00Z"),
    },
    {
      id: onLaptop.sessionId,
      device: "Chrome on Windows",
      lastUsedAt: new Date("2026-03-10T08:30:00Z"),
    },
  ]);

  setTime(dependencies, new Date("2026-03-10T09:10:00Z"));
  await onLaptop.findActor();

  const [first] = await listSessions(dependencies, ada);
  expect(first).toMatchObject({
    device: "Chrome on Windows",
    lastUsedAt: new Date("2026-03-10T09:10:00Z"),
  });
});

test("a session that has run out is not listed", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  setTime(dependencies, new Date("2026-03-10T09:00:00Z"));
  await signIn(dependencies, owner);

  setTime(dependencies, new Date("2026-03-17T09:00:00Z"));

  expect(await listSessions(dependencies, ada)).toEqual([]);
});

test.for([
  { device: "Edge on Windows", userAgent: `${laptop} Edg/143.0.0.0` },
  { device: "Opera on Windows", userAgent: `${laptop} OPR/125.0.0.0` },
  {
    device: "Safari on Mac",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Safari/605.1.15",
  },
  {
    device: "Chrome on iPhone",
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.7499.92 Mobile/15E148 Safari/604.1",
  },
  {
    device: "Chrome on Android",
    userAgent:
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36",
  },
  {
    device: "Firefox on Linux",
    userAgent: "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0",
  },
  { device: "Unknown browser on Linux", userAgent: "SomethingElse/1.0 (Linux)" },
  { device: "Unknown device", userAgent: "" },
])("a session is recognized as $device", async ({ device, userAgent }, { dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(new Date());
  await signIn(dependencies, owner, { userAgent });

  expect(await listSessions(dependencies, ada)).toEqual([expect.objectContaining({ device })]);
});

test("ending a session signs out that device and no other", async ({ dependencies }) => {
  const ada = await setUpFernway(dependencies);
  dependencies.clock.set(new Date());
  const onLaptop = await signIn(dependencies, owner, { userAgent: laptop });
  const onPhone = await signIn(dependencies, owner, { userAgent: phone });

  await endSession(dependencies, ada, onPhone.sessionId);

  expect(await onPhone.findActor()).toBeNull();
  expect(await onLaptop.findActor()).toMatchObject({ id: ada.id });
  expect(await listSessions(dependencies, ada)).toHaveLength(1);
});

test("nobody can see or end someone else's sessions, not even an Owner", async ({
  dependencies,
}) => {
  const ada = await setUpFernway(dependencies);
  await join(dependencies, ada, "support");
  dependencies.clock.set(new Date());
  const cleos = await signIn(dependencies, cleo);

  await endSession(dependencies, ada, cleos.sessionId);

  expect(await listSessions(dependencies, ada)).toEqual([]);
  expect(await cleos.findActor()).toMatchObject({ email: cleo.email });
});
