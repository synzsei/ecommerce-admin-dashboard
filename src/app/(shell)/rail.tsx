"use client";

import { LayoutGrid, ScrollText, Settings, Tags, UsersRound, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { StoreLogo } from "@/components/store-logo";
import { isAllowed, type Permission } from "@/operations/permissions";
import type { StaffMember } from "@/operations/staff-member";
import { ModeMenu } from "./mode-menu";
import { RailLink } from "./rail-item";
import { StaffMenu } from "./staff-menu";

type RailPage = { href: string; label: string; icon: LucideIcon; permission?: Permission };

/**
 * The pages the rail leads to. Add a page here when it exists, with the permission it needs, so
 * that it is hidden from whoever cannot open it.
 */
const pages: RailPage[] = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/categories", label: "Categories", icon: Tags, permission: "products:view" },
  { href: "/staff", label: "Staff", icon: UsersRound, permission: "staff:manage" },
  { href: "/activity", label: "Activity Log", icon: ScrollText, permission: "activity:view" },
  { href: "/settings", label: "Store Settings", icon: Settings, permission: "settings:manage" },
];

type RailProps = { store: { name: string; logo: string | null }; actor: StaffMember };

/** The dark icon rail, which becomes a bottom bar on phones. */
export function Rail({ store, actor }: RailProps) {
  const pathname = usePathname();
  const allowedPages = pages.filter(
    ({ permission }) => !permission || isAllowed(actor, permission),
  );

  return (
    <header className="surface-ink fixed inset-x-3 bottom-3 z-10 flex items-center rounded-card p-3 ring-4 ring-background md:inset-y-3 md:right-auto md:w-18 md:flex-col md:gap-1">
      <span
        aria-hidden
        className="hidden size-12 items-center justify-center font-display text-3xl font-semibold text-primary md:flex"
      >
        {store.logo ? <StoreLogo logo={store.logo} /> : Array.from(store.name)[0]}
      </span>
      <nav aria-label="Main" className="flex-1">
        <ul className="flex md:flex-col md:gap-1">
          {allowedPages.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <RailLink href={href} label={label} isOpen={href === pathname}>
                <Icon aria-hidden className="size-5" />
              </RailLink>
            </li>
          ))}
        </ul>
      </nav>
      <ModeMenu />
      <StaffMenu actor={actor} />
    </header>
  );
}
