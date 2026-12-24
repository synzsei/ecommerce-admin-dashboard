"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@/components/menu";

export function ExampleMenu() {
  const [choice, setChoice] = useState("first");

  return (
    <Menu>
      <MenuTrigger>
        <Button variant="secondary">Menu</Button>
      </MenuTrigger>
      <MenuContent>
        <MenuLabel>A label</MenuLabel>
        <MenuItem>An item</MenuItem>
        <MenuRadioGroup label="Example choice" value={choice} onChange={setChoice}>
          <MenuRadioItem value="first">First choice</MenuRadioItem>
          <MenuRadioItem value="second">Second choice</MenuRadioItem>
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
