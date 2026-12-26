import type { ActivityEntry } from "@/operations/activity";
import { formatMoment } from "@/operations/time-zone";

/** Who changed what, and when, in the order that the entries are given. */
export function ActivityList({
  entries,
  timeZone,
}: {
  entries: ActivityEntry[];
  timeZone: string;
}) {
  return (
    <ul className="flex flex-col">
      {entries.map(({ id, at, by, description }) => (
        <li
          key={id}
          className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 border-t border-border py-4 first:border-t-0"
        >
          <div className="min-w-0 flex-1 basis-60 wrap-anywhere">
            <p className="font-medium">{description}</p>
            <p className="text-muted-foreground">by {by}</p>
          </div>
          <time dateTime={at.toISOString()} className="text-muted-foreground">
            {formatMoment(at, timeZone)}
          </time>
        </li>
      ))}
    </ul>
  );
}
