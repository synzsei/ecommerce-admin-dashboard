"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { unexpectedProblem, type Outcome } from "@/app/outcome";
import { Button } from "@/components/button";
import { StatusDot } from "@/components/status-dot";
import type { InvitationStatus } from "@/operations/invitations";
import { resend, revoke } from "./actions";

const statusLooks = {
  pending: { label: "Pending", tone: "warning" },
  accepted: { label: "Accepted", tone: "success" },
  expired: { label: "Expired", tone: "error" },
  revoked: { label: "Revoked", tone: "error" },
} as const satisfies Record<InvitationStatus, unknown>;

export type InvitationRow = {
  id: string;
  email: string;
  status: InvitationStatus;
  /** Such as "Manager, invited by Ada Park". */
  details: string;
  /** Whether the acting Staff Member may resend and revoke it. */
  canChange: boolean;
};

export function InvitationList({ invitations }: { invitations: InvitationRow[] }) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; isProblem: boolean }>();
  const messageRef = useRef<HTMLParagraphElement>(null);

  // The button that was pressed may be gone, so what happened to it takes the focus.
  useEffect(() => messageRef.current?.focus(), [message]);

  function change(work: () => Promise<Outcome>, done: string) {
    startTransition(async () => {
      const { problem } = await work().catch(() => ({ problem: unexpectedProblem }));
      startTransition(() => setMessage({ text: problem ?? done, isProblem: Boolean(problem) }));
    });
  }

  return (
    <>
      {message && (
        <p ref={messageRef} tabIndex={-1} className="flex items-center gap-2 wrap-anywhere">
          <StatusDot tone={message.isProblem ? "error" : "success"} />
          {message.text}
        </p>
      )}
      <ul className="flex flex-col">
        {invitations.map(({ id, email, status, details, canChange }) => (
          <li
            key={id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border py-4 first:border-t-0"
          >
            <div className="min-w-0 flex-1 basis-60">
              <p className="font-medium wrap-anywhere">{email}</p>
              <p className="text-muted-foreground">{details}</p>
            </div>
            <p className="flex items-center gap-2">
              <StatusDot tone={statusLooks[status].tone} />
              {statusLooks[status].label}
            </p>
            {canChange && (
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  disabled={isPending}
                  onClick={() => change(() => resend(id), `A new link was sent to ${email}.`)}
                >
                  Resend <span className="sr-only">the Invitation to {email}</span>
                </Button>
                <Button
                  variant="secondary"
                  disabled={isPending}
                  onClick={() =>
                    change(() => revoke(id), `The Invitation to ${email} was revoked.`)
                  }
                >
                  Revoke <span className="sr-only">the Invitation to {email}</span>
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
