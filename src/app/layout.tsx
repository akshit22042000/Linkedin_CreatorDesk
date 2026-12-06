import type { Metadata, Viewport } from "next";
import "@/styles/tokens.css";
import "@/styles/ui.css";
import { ToastProvider } from "@/components/ui";

export const metadata: Metadata = { title: "CreatorDesk — LinkedIn creator marketing for India", description: "Brands and LinkedIn creators run campaigns, deals, invoices and payments in one place." };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body><ToastProvider>{children}</ToastProvider></body></html>;
}
