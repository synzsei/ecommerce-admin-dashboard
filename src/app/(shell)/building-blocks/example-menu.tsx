"use client";

import { Button } from "@/components/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/menu";

export function ExampleMenu() {
  return (
    <Menu>
      <MenuTrigger>
        <Button variant="secondary">Menu</Button>
      </MenuTrigger>
      <MenuContent>
        <MenuItem>First item</MenuItem>
        <MenuItem>Second item</MenuItem>
      </MenuContent>
    </Menu>
  );
}
