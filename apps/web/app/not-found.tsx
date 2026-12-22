"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { PageTitle } from "@/components/Prose";

export default function NotFound() {
  const { t } = useI18n();
  return (
    <div>
      <PageTitle title={t("common.notFoundTitle")} lead={t("common.notFoundBody")} />
      <Link href="/" className="text-emerald-800 underline">
        {t("common.home")}
      </Link>
    </div>
  );
}
