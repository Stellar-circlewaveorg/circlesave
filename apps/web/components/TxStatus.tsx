"use client";

import { explorerTx } from "@circlesave/sdk";
import type { TxState } from "@/lib/hooks";
import { NETWORK } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { Alert, Spinner } from "./ui";

/** Progress, success or error for one transaction, announced to screen readers. */
export function TxStatus({ tx }: { tx: TxState }) {
  const { t } = useI18n();
  return (
    <div aria-live="polite" className="mt-2 text-sm">
      {tx.state === "running" ? <Spinner label={t(`stages.${tx.stage}`)} /> : null}
      {tx.state === "done" ? (
        <Alert tone="success" role="status">
          {t("stages.done")}{" "}
          <a className="underline" href={explorerTx(NETWORK, tx.hash)} target="_blank" rel="noreferrer">
            {t("common.viewTx")}
          </a>
        </Alert>
      ) : null}
      {tx.state === "error" ? (
        <Alert tone="error" role="alert">
          {tx.message}
        </Alert>
      ) : null}
    </div>
  );
}
