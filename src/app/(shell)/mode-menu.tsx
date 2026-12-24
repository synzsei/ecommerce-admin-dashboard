"use client";

import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/menu";
import { modes, type Mode } from "@/operations/appearance";
import { useAppearance } from "./appearance-provider";
import { modeChoices } from "./mode-choices";
import { RailButton } from "./rail-item";

const label = "Light or dark";

export function ModeMenu() {
  const { shown, save } = useAppearance();
  const ChosenIcon = modeChoices[shown.mode].icon;

  async function choose(mode: Mode) {
    try {
      await save({ mode });
    } catch {
      // The rail is back to the mode that was saved, which says enough.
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
        <MenuRadioGroup label={label} value={shown.mode} onChange={choose}>
          {modes.map((mode) => {
            const { label, icon: Icon } = modeChoices[mode];
            return (
              <MenuRadioItem key={mode} value={mode}>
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
