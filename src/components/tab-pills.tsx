"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";

type TabPillsProps = { label: string; tabs: { href: string; label: string }[] };

/** Links between the views of a page, with the open one filled in. The label names the group. */
export function TabPills({ label, tabs }: TabPillsProps) {
  const pathname = usePathname();

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const isOpen = tab.href === pathname;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={isOpen ? "page" : undefined}
                className={clsx(
                  "inline-flex min-h-11 items-center rounded-control px-5 font-medium",
                  isOpen ? "surface-inverse" : "bg-card hover:bg-muted",
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
