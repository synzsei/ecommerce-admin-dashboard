"use client";

import clsx from "clsx";
import { LayoutGrid, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { StaffMember } from "@/operations/staff-member";
import type { Mode } from "../mode";
import { ModeMenu } from "./mode-menu";
import { railItemStyle, RailTip } from "./rail-item";
import { StaffMenu } from "./staff-menu";

/** The pages the rail leads to. Add a page here when it exists. */
const pages: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
];

type RailProps = { storeName: string; actor: StaffMember; mode: Mode };

/** The dark icon rail, which becomes a bottom bar on phones. */
export function Rail({ storeName, actor, mode }: RailProps) {
  const pathname = usePathname();

  return (
    <header className="surface-ink fixed inset-x-3 bottom-3 z-10 flex items-center gap-1 rounded-card p-3 ring-4 ring-background md:inset-y-3 md:right-auto md:w-18 md:flex-col">
      <span
        aria-hidden
        className="hidden size-12 items-center justify-center font-display text-3xl font-semibold text-primary md:flex"
      >
        {Array.from(storeName)[0]}
      </span>
      <nav aria-label="Main" className="flex-1">
        <ul className="flex gap-1 md:flex-col">
          {pages.map(({ href, label, icon: Icon }) => {
            const isOpen = href === pathname;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-label={label}
                  aria-current={isOpen ? "page" : undefined}
                  className={clsx(railItemStyle, isOpen && "surface-primary")}
                >
                  <Icon aria-hidden className="size-5" />
                  <RailTip>{label}</RailTip>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <ModeMenu mode={mode} />
      <StaffMenu actor={actor} />
    </header>
  );
}
