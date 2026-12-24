import { Ellipsis } from "lucide-react";
import Link from "next/link";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/menu";
import type { RailPage } from "./rail";
import { RailButton, type Current } from "./rail-item";

/** On phones, leads to the pages that do not fit into the bottom bar. */
export function MoreMenu({ pages }: { pages: (RailPage & { current: Current })[] }) {
  return (
    <Menu>
      <MenuTrigger>
        <RailButton label="More pages" isCurrent={pages.some(({ current }) => current)}>
          <Ellipsis aria-hidden className="size-5" />
        </RailButton>
      </MenuTrigger>
      <MenuContent>
        {pages.map(({ href, label, icon: Icon, current }) => (
          <MenuItem key={href} asChild>
            <Link href={href} aria-current={current}>
              <Icon aria-hidden className="size-5" />
              {label}
            </Link>
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}
