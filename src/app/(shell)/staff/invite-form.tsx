"use client";

import { Boxes, Crown, Headset, ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { settle } from "@/app/outcome";
import { Button } from "@/components/button";
import { ChoiceGroup } from "@/components/choice-group";
import { StatusDot } from "@/components/status-dot";
import { TextField } from "@/components/text-field";
import { roleNames, type Role } from "@/operations/roles";
import { invite } from "./actions";

const roleIcons: Record<Role, LucideIcon> = {
  owner: Crown,
  admin: ShieldCheck,
  manager: Boxes,
  support: Headset,
};

// The Role that may do least comes first, so that nobody gets more by oversight.
const blank = { email: "", role: "support" as Role };

/** Offers only the Roles that the acting Staff Member may invite someone to. */
export function InviteForm({ roles }: { roles: Role[] }) {
  const [invitation, setInvitation] = useState(blank);
  const [result, setResult] = useState<{ sentTo?: string; problem?: string }>({});
  const [isPending, startTransition] = useTransition();

  // Not a form action: after one, React resets the form, and the Role on screen would no longer be
  // the one that is sent.
  function submit(event: React.SubmitEvent) {
    event.preventDefault();
    startTransition(async () => {
      const { problem } = await settle(invite(invitation));
      startTransition(() => {
        setResult(problem ? { problem } : { sentTo: invitation.email });
        // Unless the next one was already being filled in meanwhile.
        if (!problem) setInvitation((current) => (current === invitation ? blank : current));
      });
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <TextField
        label="Email"
        type="email"
        autoComplete="off"
        required
        value={invitation.email}
        onChange={(event) => setInvitation({ ...invitation, email: event.target.value })}
      />
      <ChoiceGroup
        label="Role"
        choices={roles.map((role) => {
          const Icon = roleIcons[role];
          return { value: role, label: roleNames[role], sample: <Icon className="size-5" /> };
        })}
        value={invitation.role}
        onChange={(role) => setInvitation({ ...invitation, role })}
      />
      <Link href="/roles" className="self-start py-1 underline">
        See what each Role can do
      </Link>
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Sending…" : "Send Invitation"}
        </Button>
        <p role="status" className="flex items-center gap-2 wrap-anywhere empty:hidden">
          {result.sentTo && !isPending && (
            <>
              <StatusDot tone="success" />
              Sent to {result.sentTo}.
            </>
          )}
        </p>
      </div>
      <p role="alert" className="text-error empty:hidden">
        {!isPending && result.problem}
      </p>
    </form>
  );
}
