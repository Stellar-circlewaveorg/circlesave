"use client";

import type { ReactNode } from "react";
import { I18nProvider } from "@/lib/i18n";
import { WalletProvider } from "@/lib/wallet";
import { Header } from "@/components/Header";
import { Footer, TestnetBanner } from "@/components/Chrome";
import { SkipLink } from "@/components/SkipLink";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <WalletProvider>
        <SkipLink />
        <TestnetBanner />
        <Header />
        <main id="main" className="mx-auto max-w-3xl px-4 py-6">
          {children}
        </main>
        <Footer />
      </WalletProvider>
    </I18nProvider>
  );
}
