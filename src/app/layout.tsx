import type { Metadata } from "next";
import "@fontsource-variable/funnel-display";
import "@fontsource-variable/funnel-sans";
import "./globals.css";
import { readMode } from "./read-mode";

export const metadata: Metadata = { title: "Store dashboard" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode={await readMode()}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
