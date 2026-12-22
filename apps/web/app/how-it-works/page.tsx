"use client";

import Link from "next/link";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { Card } from "@/components/ui";
import { H2, PageTitle } from "@/components/Prose";

export default function HowItWorks() {
  const { t } = useI18n();
  const sections: [MessageKey, MessageKey[]][] = [
    ["how.basicsTitle", ["how.basics"]],
    ["how.problemTitle", ["how.problem"]],
    ["how.ruleTitle", ["how.rule"]],
    ["how.exampleTitle", ["how.example"]],
    ["how.missTitle", ["how.missCovered", "how.missRemoved", "how.missNobody"]],
    ["how.settleTitle", ["how.settle"]],
    ["how.limitsTitle", ["how.limits"]],
  ];
  return (
    <article>
      <PageTitle title={t("how.title")} lead={t("how.lead")} />
      <div className="space-y-6">
        {sections.map(([title, paras]) => (
          <section key={title}>
            <H2>{t(title)}</H2>
            {paras.map((p) => (
              <p key={p} className="mb-2 text-stone-800">
                {t(p)}
              </p>
            ))}
          </section>
        ))}
        <Card className="border-emerald-300 bg-emerald-50">
          <H2>{t("how.guaranteeTitle")}</H2>
          <p>{t("how.guarantee")}</p>
        </Card>
        <Link href="/legal" className="text-emerald-800 underline">
          {t("how.safetyLink")}
        </Link>
      </div>
    </article>
  );
}
