"use client";

import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { Card } from "@/components/ui";
import { H2 } from "@/components/Prose";

export default function Home() {
  const { t } = useI18n();
  const steps = [
    ["home.step1Title", "home.step1"],
    ["home.step2Title", "home.step2"],
    ["home.step3Title", "home.step3"],
  ] as const;
  return (
    <div className="space-y-8">
      <section className="space-y-4 pt-2">
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">{t("home.title")}</h1>
        <p className="text-lg text-stone-700">{t("home.lead")}</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/create" className="inline-flex min-h-11 items-center justify-center rounded-lg bg-emerald-700 px-5 py-2 font-medium text-white hover:bg-emerald-800">
            {t("home.ctaCreate")}
          </Link>
          <Link href="/demo" className="inline-flex min-h-11 items-center justify-center rounded-lg border border-stone-300 bg-white px-5 py-2 font-medium hover:bg-stone-100">
            {t("home.ctaDemo")}
          </Link>
        </div>
      </section>

      <section aria-labelledby="steps">
        <H2 id="steps">{t("home.stepsTitle")}</H2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map(([title, body], i) => (
            <li key={title}>
              <Card as="div" className="h-full">
                <p className="text-sm font-semibold text-emerald-800">{i + 1}</p>
                <h3 className="font-semibold">{t(title)}</h3>
                <p className="mt-1 text-stone-700">{t(body)}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      <Card labelledBy="promise" className="border-emerald-300 bg-emerald-50">
        <H2 id="promise">{t("home.guaranteeTitle")}</H2>
        <p>{t("home.guarantee")}</p>
      </Card>

      <section aria-labelledby="different">
        <H2 id="different">{t("home.differentTitle")}</H2>
        <p className="text-stone-700">{t("home.different")}</p>
        <Link href="/how-it-works" className="mt-2 inline-block text-emerald-800 underline">
          {t("home.readMore")}
        </Link>
      </section>
    </div>
  );
}
