"use client";

import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/menu";
import { StatusDot } from "@/components/status-dot";
import { roleNames, type Role } from "@/operations/roles";
import { endAccess, giveRole, restoreAccess } from "./actions";
import { useChange } from "./use-change";

export type StaffRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  isDeactivated: boolean;
  /** Whether the acting Staff Member may manage them. */
  canChange: boolean;
};

type StaffListProps = {
  staff: StaffRow[];
  /** The Roles that the acting Staff Member may give. */
  roles: Role[];
};

/** Everyone who works or worked on the Store, each with a menu for what can be changed. */
export function StaffList({ staff, roles }: StaffListProps) {
  const { change, isPending, message } = useChange();

  return (
    <>
      {message}
      <ul className="flex flex-col">
        {staff.map(({ id, name, email, role, isDeactivated, canChange }) => (
          <li
            key={id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border py-4 first:border-t-0"
          >
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
              <Avatar name={name} />
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere">{name}</p>
                <p className="text-muted-foreground wrap-anywhere">{email}</p>
              </div>
            </div>
            <p className="sm:w-24">{roleNames[role]}</p>
            <p className="flex items-center gap-2 sm:w-32">
              <StatusDot tone={isDeactivated ? "error" : "success"} />
              {isDeactivated ? "Deactivated" : "Active"}
            </p>
            <div className="flex sm:w-28 sm:justify-end">
              {canChange && (
                <Menu>
                  <MenuTrigger>
                    <Button variant="secondary" disabled={isPending}>
                      Manage <span className="sr-only">{name}</span>
                    </Button>
                  </MenuTrigger>
                  <MenuContent>
                    <MenuLabel>Role</MenuLabel>
                    <MenuRadioGroup
                      label="Role"
                      value={role}
                      onChange={(chosen) =>
                        change(
                          () => giveRole(id, chosen),
                          `${name} now has the Role ${roleNames[chosen]}.`,
                        )
                      }
                    >
                      {roles.map((choice) => (
                        <MenuRadioItem key={choice} value={choice}>
                          {roleNames[choice]}
                        </MenuRadioItem>
                      ))}
                    </MenuRadioGroup>
                    <MenuSeparator />
                    <MenuItem
                      onSelect={() =>
                        isDeactivated
                          ? change(() => restoreAccess(id), `${name} can sign in again.`)
                          : change(
                              () => endAccess(id),
                              `${name} was signed out and can no longer sign in.`,
                            )
                      }
                    >
                      {isDeactivated ? "Reactivate" : "Deactivate"}
                    </MenuItem>
                  </MenuContent>
                </Menu>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
