"use client";

import {
  Boxes,
  ContactRound,
  LayoutGrid,
  Package,
  ReceiptText,
  ScrollText,
  Settings,
  Tags,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import clsx from "clsx";
import { usePathname } from "next/navigation";
import { StoreLogo } from "@/components/store-logo";
import { isAllowed, type Permission } from "@/operations/permissions";
import type { StaffMember } from "@/operations/staff-member";
import { ModeMenu } from "./mode-menu";
import { MoreMenu } from "./more-menu";
import { RailLink, type Current } from "./rail-item";
import { StaffMenu } from "./staff-menu";

export type RailPage = { href: string; label: string; icon: LucideIcon; permission?: Permission };

/**
 * The pages the rail leads to. Add a page here when it exists, with the permission it needs, so
 * that it is hidden from whoever cannot open it.
 */
const pages: RailPage[] = [
  { href: "/", label: "Dashboard", icon: LayoutGrid },
  { href: "/orders", label: "Orders", icon: ReceiptText, permission: "orders:view" },
  { href: "/products", label: "Products", icon: Package, permission: "products:view" },
  { href: "/inventory", label: "Inventory", icon: Boxes, permission: "inventory:view" },
  { href: "/categories", label: "Categories", icon: Tags, permission: "products:view" },
  { href: "/customers", label: "Customers", icon: ContactRound, permission: "customers:view" },
  { href: "/staff", label: "Staff", icon: UsersRound, permission: "staff:manage" },
  { href: "/activity", label: "Activity Log", icon: ScrollText, permission: "activity:view" },
  { href: "/settings", label: "Store Settings", icon: Settings, permission: "settings:manage" },
];

/** How many pages fit into the bottom bar of a phone 360 px wide, next to its two menus. */
const PAGES_ON_PHONES = 5;

/** The page of a single Product, for example, belongs to Products. */
function readCurrent(href: string, pathname: string): Current {
  if (href === pathname) return "page";
  return href !== "/" && pathname.startsWith(`${href}/`) ? "true" : undefined;
}

type RailProps = { store: { name: string; logo: string | null }; actor: StaffMember };

/** The dark icon rail, which becomes a bottom bar on phones. */
export function Rail({ store, actor }: RailProps) {
  const pathname = usePathname();
  const allowedPages = pages
    .filter(({ permission }) => !permission || isAllowed(actor, permission))
    .map((page) => ({ ...page, current: readCurrent(page.href, pathname) }));
  // If they do not all fit, the last place is for the menu with the rest.
  const shownOnPhones =
    allowedPages.length > PAGES_ON_PHONES ? PAGES_ON_PHONES - 1 : allowedPages.length;
  const more = allowedPages.slice(shownOnPhones);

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
          {allowedPages.map(({ href, label, icon: Icon, current }, index) => (
            <li key={href} className={clsx(index >= shownOnPhones && "hidden md:block")}>
              <RailLink href={href} label={label} current={current}>
                <Icon aria-hidden className="size-5" />
              </RailLink>
            </li>
          ))}
          {more.length > 0 && (
            <li className="md:hidden">
              <MoreMenu pages={more} />
            </li>
          )}
        </ul>
      </nav>
      <ModeMenu />
      <StaffMenu actor={actor} />
    </header>
  );
}
