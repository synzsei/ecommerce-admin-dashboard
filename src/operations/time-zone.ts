/** Every time zone the Store can be in, by the names that Postgres knows too. */
export const timeZones = ["UTC", ...Intl.supportedValuesOf("timeZone")];

/** Such as "America/New York". */
export const describeTimeZone = (timeZone: string) => timeZone.replaceAll("_", " ");

/** Such as "Mar 10, 2026, 9:00 AM", for wherever a page shows when something happened. */
export function formatMoment(moment: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(moment);
}
