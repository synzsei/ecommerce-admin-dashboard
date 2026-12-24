"use client";

import { LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "@/components/menu";
import type { StaffMember } from "@/operations/staff-member";
import { authClient } from "../auth-client";
import { railItemStyle, RailTip } from "./rail-item";

/** Who is signed in, and signing out. */
export function StaffMenu({ actor }: { actor: StaffMember }) {
  const router = useRouter();
  const [problem, setProblem] = useState<string>();

  async function signOut() {
    setProblem(undefined);
    const { error } = await authClient.signOut();
    if (error) {
      setProblem("Signing out did not work. Try again.");
      return;
    }
    router.replace("/sign-in");
    // Drops pages the router kept from while signed in.
    router.refresh();
  }

  return (
    <>
      <Menu>
        <MenuTrigger>
          <button type="button" aria-label={actor.name} className={railItemStyle}>
            <Avatar name={actor.name} />
            <RailTip>{actor.name}</RailTip>
          </button>
        </MenuTrigger>
        <MenuContent>
          <MenuLabel>
            <span className="block font-medium">{actor.name}</span>
            <span className="block text-sm text-muted-foreground">{actor.email}</span>
          </MenuLabel>
          <MenuItem asChild>
            <Link href="/profile">
              <UserRound aria-hidden className="size-5" />
              Your profile
            </Link>
          </MenuItem>
          <MenuItem onSelect={signOut}>
            <LogOut aria-hidden className="size-5" />
            Sign out
          </MenuItem>
        </MenuContent>
      </Menu>
      <p
        role="alert"
        className="fixed right-3 bottom-24 left-3 rounded-control bg-error-soft px-5 py-3 text-error empty:hidden md:right-auto md:bottom-3 md:left-24"
      >
        {problem}
      </p>
    </>
  );
}
