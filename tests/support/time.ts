import { vi } from "vitest";

/**
 * Moves the time for sign-in, which has a clock of its own, as well as for operations.
 * Whoever uses this calls vi.useRealTimers() after each test.
 */
export function setTime(dependencies: { clock: { set(moment: Date): void } }, moment: Date) {
  vi.useFakeTimers({ toFake: ["Date"], now: moment });
  dependencies.clock.set(moment);
}
