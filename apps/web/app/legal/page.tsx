"use client";

import { useI18n } from "@/lib/i18n";
import { PageTitle } from "@/components/Prose";

export default function Legal() {
  const { t } = useI18n();
  return (
    <article>
      <PageTitle title={t("legal.title")} />
      <div className="space-y-3 text-stone-800">
        {(["legal.p1", "legal.p2", "legal.p3", "legal.p4", "legal.p5"] as const).map((k) => (
          <p key={k}>{t(k)}</p>
        ))}
      </div>
    </article>
  );
}
