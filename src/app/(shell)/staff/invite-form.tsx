"use client";

import { Boxes, Crown, Headset, ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { unexpectedProblem } from "@/app/outcome";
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

type Attempt = { email: string; sentTo?: string; problem?: string };

/** Offers only the Roles that the acting Staff Member may invite someone to. */
export function InviteForm({ roles }: { roles: Role[] }) {
  // The Role that may do least, so that nobody gets more by oversight.
  const [role, setRole] = useState<Role>("support");
  const [attempt, action, isPending] = useActionState(send, { email: "" });

  async function send(_previous: Attempt, form: FormData): Promise<Attempt> {
    const email = String(form.get("email"));
    try {
      const { problem } = await invite({ email, role });
      return problem ? { email, problem } : { email: "", sentTo: email };
    } catch {
      return { email, problem: unexpectedProblem };
    }
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <TextField
        label="Email"
        type="email"
        name="email"
        autoComplete="off"
        required
        defaultValue={attempt.email}
      />
      <ChoiceGroup
        label="Role"
        choices={roles.map((role) => {
          const Icon = roleIcons[role];
          return { value: role, label: roleNames[role], sample: <Icon className="size-5" /> };
        })}
        value={role}
        onChange={setRole}
      />
      <Link href="/roles" className="self-start py-1 underline">
        See what each Role can do
      </Link>
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Sending…" : "Send Invitation"}
        </Button>
        <p role="status" className="flex items-center gap-2 wrap-anywhere empty:hidden">
          {attempt.sentTo && !isPending && (
            <>
              <StatusDot tone="success" />
              Sent to {attempt.sentTo}.
            </>
          )}
        </p>
      </div>
      <p role="alert" className="text-error empty:hidden">
        {!isPending && attempt.problem}
      </p>
    </form>
  );
}
