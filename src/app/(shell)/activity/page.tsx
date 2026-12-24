import { ScrollText, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import type { z } from "zod";
import { Button, buttonStyle } from "@/components/button";
import { Card } from "@/components/card";
import { IconPill, PageHeadline } from "@/components/page-headline";
import { SelectField } from "@/components/select-field";
import { TextField } from "@/components/text-field";
import {
  activityFilterInput,
  listActivity,
  listActivityPeople,
  type ActivityFilter,
} from "@/operations/activity";
import { isAllowed } from "@/operations/permissions";
import { STORE_TIME_ZONE } from "@/operations/time-zone";
import { requireActingStaffMember } from "@/server/acting-staff-member";
import { getDependencies } from "@/server/dependencies";
import { NotAllowed } from "../not-allowed";

export const metadata: Metadata = { title: "Activity Log" };

const momentFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: STORE_TIME_ZONE,
});

type SearchParams = Record<string, string | string[] | undefined>;

/** What the link narrows the log to. Any part that makes no sense is left out. */
function readFilter({ by, from, to, page }: SearchParams): ActivityFilter {
  const { shape } = activityFilterInput;
  const read = <Value,>(schema: z.ZodType<Value>, value: unknown) => schema.safeParse(value).data;
  return {
    staffMemberId: read(shape.staffMemberId, by),
    from: read(shape.from, from),
    to: read(shape.to, to),
    page: read(shape.page, Number(page)),
  };
}

function linkTo({ staffMemberId, from, to }: ActivityFilter, page: number) {
  const chosen = Object.entries({ by: staffMemberId, from, to, page: String(page) });
  const params = chosen.filter((param): param is [string, string] => param[1] !== undefined);
  return `/activity?${new URLSearchParams(params)}`;
}

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const actor = await requireActingStaffMember();
  if (!isAllowed(actor, "activity:view")) return <NotAllowed actor={actor} />;

  const filter = readFilter(await searchParams);
  const { staffMemberId, from, to, page = 1 } = filter;
  const isNarrowed = Boolean(staffMemberId || from || to);
  const dependencies = getDependencies();
  const [{ entries, hasOlder }, people] = await Promise.all([
    listActivity(dependencies, actor, filter),
    listActivityPeople(dependencies, actor),
  ]);

  return (
    <>
      <PageHeadline>
        Who <IconPill icon={UserRound} /> changed what,{" "}
        <IconPill icon={ScrollText} tone="inverse" /> and when
      </PageHeadline>
      <Card title="Activity Log">
        {/* The key starts the fields over whenever the link says something else. */}
        <Form
          key={linkTo(filter, 1)}
          action="/activity"
          className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <SelectField label="Staff Member" name="by" defaultValue={staffMemberId}>
            <option value="">Everyone</option>
            {people.map(({ id, name, email }) => (
              <option key={id} value={id}>
                {name} ({email})
              </option>
            ))}
          </SelectField>
          <TextField label="From" type="date" name="from" defaultValue={from} />
          <TextField label="To" type="date" name="to" defaultValue={to} />
          <Button type="submit">Show</Button>
        </Form>
        <p className="text-muted-foreground">Days and times are in {STORE_TIME_ZONE}.</p>
        {entries.length === 0 && (
          <p>{isNarrowed || page > 1 ? "Nothing matches." : "Nothing has been changed yet."}</p>
        )}
        {entries.length > 0 && (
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
                  {momentFormat.format(at)}
                </time>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2 empty:hidden">
          {page > 1 && (
            <Link href={linkTo(filter, page - 1)} className={buttonStyle("secondary")}>
              Newer
            </Link>
          )}
          {hasOlder && (
            <Link href={linkTo(filter, page + 1)} className={buttonStyle("secondary")}>
              Older
            </Link>
          )}
          {(isNarrowed || page > 1) && (
            <Link href="/activity" className={buttonStyle("secondary")}>
              Show everything
            </Link>
          )}
        </div>
      </Card>
    </>
  );
}
