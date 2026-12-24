"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { DropdownMenu } from "radix-ui";

/** A button that opens a menu. Its parts: MenuTrigger, then MenuContent holding the items. */
export function Menu({ children }: { children: React.ReactNode }) {
  // Not modal, so opening it neither locks scrolling nor shifts the page.
  return <DropdownMenu.Root modal={false}>{children}</DropdownMenu.Root>;
}

/** Turns the button inside it into the one that opens the menu. */
export function MenuTrigger({ children }: { children: React.ReactElement }) {
  return <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>;
}

export function MenuContent({ children }: { children: React.ReactNode }) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        side="top"
        align="start"
        sideOffset={12}
        collisionPadding={12}
        className="z-20 min-w-56 max-w-[calc(100vw-1.5rem)] rounded-menu border border-border bg-popover p-1.5 text-foreground shadow-menu"
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

export function MenuLabel({ children }: { children: React.ReactNode }) {
  return <DropdownMenu.Label className="px-3 py-2 wrap-break-word">{children}</DropdownMenu.Label>;
}

/** A line between items that do different things. */
export function MenuSeparator() {
  return <DropdownMenu.Separator className="my-1.5 border-t border-border" />;
}

const itemStyle = clsx(
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-menu-item px-3 data-highlighted:bg-muted",
  // Inside the item, where the menu's edge cannot cut it off.
  "focus-visible:-outline-offset-3",
);

type MenuItemProps = {
  onSelect?: () => void;
  /** Gives the item's look and behavior to the link inside it. */
  asChild?: boolean;
  children: React.ReactNode;
};

export function MenuItem(props: MenuItemProps) {
  return <DropdownMenu.Item className={itemStyle} {...props} />;
}

type MenuRadioGroupProps<Value extends string> = {
  label: string;
  value: Value;
  onChange: (value: Value) => void;
  children: React.ReactNode;
};

/** Menu items of which one is chosen. */
export function MenuRadioGroup<Value extends string>({
  label,
  onChange,
  ...props
}: MenuRadioGroupProps<Value>) {
  return (
    <DropdownMenu.RadioGroup
      aria-label={label}
      // The items inside have no other values than the ones they are given.
      onValueChange={(value) => onChange(value as Value)}
      {...props}
    />
  );
}

export function MenuRadioItem({ value, children }: { value: string; children: React.ReactNode }) {
  return (
    <DropdownMenu.RadioItem value={value} className={itemStyle}>
      {children}
      <DropdownMenu.ItemIndicator className="ml-auto">
        <Check aria-hidden className="size-5" />
      </DropdownMenu.ItemIndicator>
    </DropdownMenu.RadioItem>
  );
}
