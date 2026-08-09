import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Blockwise — Modular learning authoring",
  description: "Create interactive, accessible learning experiences one block at a time.",
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
