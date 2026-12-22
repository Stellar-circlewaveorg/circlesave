"use client";

import Link from "next/link";
import { explorerContract } from "@circlesave/sdk";
import { CONTRACT_ID, NETWORK, REPO_URL } from "@/lib/config";
import { LOCALES, useI18n } from "@/lib/i18n";

export function TestnetBanner() {
  const { t, locale } = useI18n();
  const unreviewed = LOCALES.find((l) => l.code === locale && !l.reviewed);
  return (
    <div className="bg-amber-100 text-amber-950">
      <p className="mx-auto max-w-3xl px-4 py-2 text-sm">
        <strong>{t("banner.testnet")}</strong>{" "}
        <Link href="/legal" className="underline">
          {t("banner.learn")}
        </Link>
      </p>
      {unreviewed ? <p className="mx-auto max-w-3xl px-4 pb-2 text-sm">{t("lang.reviewNotice")}</p> : null}
    </div>
  );
}

export function Footer() {
  const { t } = useI18n();
  return (
    <footer className="mt-12 border-t border-stone-200 bg-white">
      <div className="mx-auto flex max-w-3xl flex-col gap-2 px-4 py-6 text-sm text-stone-600 sm:flex-row sm:flex-wrap sm:gap-4">
        <span>{t("footer.tagline")}</span>
        <Link href="/legal" className="underline">
          {t("footer.legal")}
        </Link>
        <a href={explorerContract(NETWORK, CONTRACT_ID)} target="_blank" rel="noreferrer" className="underline">
          {t("footer.contract")}
        </a>
        {REPO_URL ? (
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="underline">
            {t("footer.source")}
          </a>
        ) : null}
      </div>
    </footer>
  );
}
