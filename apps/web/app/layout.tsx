import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import en from "@/messages/en.json";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: en.meta.title, template: "%s · CircleSave" },
  description: en.meta.description,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#047857",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
