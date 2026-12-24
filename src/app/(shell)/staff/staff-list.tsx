"use client";

import { useChange } from "@/app/use-change";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/button";
import { ChangeMessage } from "@/components/change-message";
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
import type { ListedStaffMember } from "@/operations/staff";
import { deactivateStaffMember, changeStaffRole, reactivateStaffMember } from "./actions";

type StaffListProps = {
  staff: ListedStaffMember[];
  /** The Roles that the acting Staff Member may give. */
  roles: Role[];
};

/** Everyone who works or worked on the Store, each with a menu for what can be changed. */
export function StaffList({ staff, roles }: StaffListProps) {
  const { isPending, result, change } = useChange();

  return (
    <>
      <ChangeMessage result={result} />
      <ul className="flex flex-col">
        {staff.map(({ id, name, email, image, role, isDeactivated, canChange }) => (
          <li
            key={id}
            className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-border py-4 first:border-t-0"
          >
            <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
              <Avatar name={name} image={image} />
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
                          () => changeStaffRole(id, chosen),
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
                          ? change(() => reactivateStaffMember(id), `${name} can sign in again.`)
                          : change(
                              () => deactivateStaffMember(id),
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
