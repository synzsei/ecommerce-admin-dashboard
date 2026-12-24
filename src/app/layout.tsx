import type { Metadata } from "next";
import "@fontsource-variable/funnel-display";
import "@fontsource-variable/funnel-sans";
import "./globals.css";
import { readAppearance } from "./read-appearance";

export const metadata: Metadata = { title: "Store dashboard" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { preset, radius, mode } = await readAppearance();

  return (
    <html lang="en" data-preset={preset} data-radius={radius} data-mode={mode}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
