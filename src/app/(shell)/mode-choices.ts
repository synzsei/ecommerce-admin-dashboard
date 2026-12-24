import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import type { Mode } from "@/operations/appearance";

export const modeChoices: Record<Mode, { label: string; icon: LucideIcon }> = {
  light: { label: "Light", icon: Sun },
  dark: { label: "Dark", icon: Moon },
  device: { label: "Same as device", icon: Monitor },
};
