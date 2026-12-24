"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/menu";
import { keepMode } from "../keep-mode";
import { modes, toMode, type Mode } from "../mode";
import { RailButton } from "./rail-item";

const label = "Light or dark";
const choices: Record<Mode, { label: string; icon: LucideIcon }> = {
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
  device: { label: "Same as device", icon: Monitor },
};

function draw(mode: Mode) {
  document.documentElement.dataset.mode = mode;
}

export function ModeMenu({ mode }: { mode: Mode }) {
  const ChosenIcon = choices[mode].icon;

  async function choose(choice: Mode) {
    // At once, without waiting for the server.
    draw(choice);
    try {
      await keepMode(choice);
    } catch {
      // It was not kept, so go back to what the next page will show.
      draw(mode);
    }
  }

  return (
    <Menu>
      <MenuTrigger>
        <RailButton label={label}>
          <ChosenIcon aria-hidden className="size-5" />
        </RailButton>
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup label={label} value={mode} onChange={(value) => choose(toMode(value))}>
          {modes.map((value) => {
            const { label, icon: Icon } = choices[value];
            return (
              <MenuRadioItem key={value} value={value}>
                <Icon aria-hidden className="size-5" />
                {label}
              </MenuRadioItem>
            );
          })}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}
