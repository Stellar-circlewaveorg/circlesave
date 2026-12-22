"use client";

import { useI18n } from "@/lib/i18n";
import { ErrorState } from "@/components/ui";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  return <ErrorState message={t("common.unknownError")} onRetry={reset} />;
}
