"use client";

import { useChange } from "@/app/use-change";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
import { endSession } from "./actions";

export type SessionRow = {
  id: string;
  /** Such as "Chrome on Windows". */
  device: string;
  /** Such as "Last used 3 hours ago". */
  lastUse: string;
};

export function SessionList({ sessions }: { sessions: SessionRow[] }) {
  const { isPending, result, change } = useChange();

  return (
    <>
      <ChangeMessage result={result} />
      <ul className="flex flex-col">
        {sessions.map(({ id, device, lastUse }) => (
          <li
            key={id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border py-4 first:border-t-0"
          >
            <div className="min-w-0 flex-1 basis-40">
              <p className="font-medium">{device}</p>
              <p className="text-muted-foreground">{lastUse}</p>
            </div>
            <Button
              variant="secondary"
              disabled={isPending}
              onClick={() => change(() => endSession(id), `The session in ${device} was ended.`)}
            >
              End{" "}
              <span className="sr-only">
                the session in {device}, {lastUse}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
