import { vi } from "vitest";
import type { createClock } from "./stand-ins";

export type WithClock = { clock: ReturnType<typeof createClock> };

/**
 * Moves the time for sign-in, which has a clock of its own, as well as for operations.
 * Whoever uses this calls vi.useRealTimers() after each test.
 */
export function setTime(dependencies: WithClock, moment: Date) {
  vi.useFakeTimers({ toFake: ["Date"], now: moment });
  dependencies.clock.set(moment);
}
