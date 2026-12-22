"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useI18n, LOCALES, type Locale } from "@/lib/i18n";
import { useWallet } from "@/lib/wallet";
import { shortAddress } from "@/lib/format";
import { Button } from "./ui";

const links = [
  { href: "/create", key: "nav.create" },
  { href: "/me", key: "nav.me" },
  { href: "/how-it-works", key: "nav.how" },
  { href: "/demo", key: "nav.demo" },
] as const;

export function Header() {
  const { t } = useI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="text-lg font-bold text-emerald-800">
          CircleSave
        </Link>
        <div className="flex items-center gap-2">
          <ConnectButton />
          <button
            type="button"
            className="min-h-11 rounded-lg border border-stone-300 px-3 sm:hidden"
            aria-expanded={open}
            aria-controls="main-nav"
            onClick={() => setOpen((o) => !o)}
          >
            {t("nav.menu")}
          </button>
        </div>
      </div>
      <nav id="main-nav" aria-label={t("nav.menu")} className={`${open ? "block" : "hidden"} border-t border-stone-100 sm:block`}>
        <ul className="mx-auto flex max-w-3xl flex-col gap-1 px-4 py-2 sm:flex-row sm:flex-wrap sm:gap-4">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={path === l.href ? "page" : undefined}
                className="block min-h-11 py-2 text-stone-700 hover:text-emerald-800 aria-[current=page]:font-semibold aria-[current=page]:text-emerald-800"
              >
                {t(l.key)}
              </Link>
            </li>
          ))}
          <li className="sm:ml-auto">
            <LanguageSwitch />
          </li>
        </ul>
      </nav>
    </header>
  );
}

export function LanguageSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <label className="flex min-h-11 items-center gap-2 text-sm text-stone-700">
      <span>{t("lang.label")}</span>
      <select
        className="rounded-md border border-stone-300 bg-white px-2 py-1"
        value={locale}
        onChange={(e) => setLocale(e.target.value as Locale)}
      >
        {LOCALES.map((l) => (
          <option key={l.code} value={l.code}>
            {t(`lang.${l.code}`)}
            {l.reviewed ? "" : ` (${t("lang.needsReview")})`}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ConnectButton() {
  const { t } = useI18n();
  const { address, connect, disconnect, connecting } = useWallet();
  if (address) {
    return (
      <Button variant="secondary" onClick={disconnect} title={t("wallet.connectedAs", { address })}>
        <span className="font-mono">{shortAddress(address)}</span>
        <span className="sr-only">{t("wallet.disconnect")}</span>
      </Button>
    );
  }
  return (
    <Button onClick={connect} disabled={connecting}>
      {connecting ? t("wallet.connecting") : t("wallet.connect")}
    </Button>
  );
}
