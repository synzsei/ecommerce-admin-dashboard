"use client";

import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/menu";
import { MODE_COOKIE, modes, toMode, type Mode } from "../mode";
import { railItemStyle, RailTip } from "./rail-item";

const label = "Light or dark";
const choices: Record<Mode, { label: string; icon: LucideIcon }> = {
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
  device: { label: "Same as device", icon: Monitor },
};

/** The longest that browsers keep a cookie: 400 days. */
const COOKIE_LIFETIME = 400 * 24 * 60 * 60;

function applyMode(mode: Mode) {
  document.cookie = `${MODE_COOKIE}=${mode}; path=/; max-age=${COOKIE_LIFETIME}; samesite=lax`;
  // At once, without waiting for the server to draw the page again.
  document.documentElement.dataset.mode = mode;
}

export function ModeMenu({ mode }: { mode: Mode }) {
  const router = useRouter();
  const ChosenIcon = choices[mode].icon;

  return (
    <Menu>
      <MenuTrigger>
        <button type="button" aria-label={label} className={railItemStyle}>
          <ChosenIcon aria-hidden className="size-5" />
          <RailTip>{label}</RailTip>
        </button>
      </MenuTrigger>
      <MenuContent>
        <MenuRadioGroup
          label={label}
          value={mode}
          onChange={(value) => {
            applyMode(toMode(value));
            router.refresh();
          }}
        >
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
