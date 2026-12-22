"use client";

import { useCallback, useEffect, useState } from "react";
import { Asset } from "@stellar/stellar-sdk";
import { circleClient, NETWORK, TOKEN } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { useTx } from "@/lib/hooks";
import { useWallet } from "@/lib/wallet";
import { usdc } from "@/lib/format";
import { Alert, Button } from "./ui";
import { TxStatus } from "./TxStatus";

const ASSET = new Asset(TOKEN.code, TOKEN.issuer);

type Status = "checking" | "ok" | "no-account" | "no-trustline" | "error";

/** USDC readiness of the connected account: exists, has a trustline, and its balance. */
export function useUsdc() {
  const { address } = useWallet();
  const [status, setStatus] = useState<Status>("checking");
  const [balance, setBalance] = useState<bigint>(0n);
  const check = useCallback(async () => {
    if (!address) return;
    try {
      const c = circleClient();
      const s = await c.canReceive(address, ASSET);
      setStatus(s);
      setBalance(s === "ok" ? await c.balance(address, ASSET) : 0n);
    } catch {
      setStatus("error");
    }
  }, [address]);
  useEffect(() => {
    // Checking the newly connected account.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
  }, [check]);
  return { status, balance, recheck: check };
}

/** Shows what is missing for the connected account to use USDC, with a button to add it. */
export function UsdcCheck({ need }: { need?: bigint }) {
  const { t } = useI18n();
  const { signer } = useWallet();
  const { status, balance, recheck } = useUsdc();
  const { tx, run } = useTx();
  if (!signer || status === "checking" || status === "error") return null;
  if (status === "no-account") {
    return (
      <Alert tone="warn">
        <p>{t("wallet.noAccount")}</p>
        <a className="underline" href={`${NETWORK.friendbotUrl}/?addr=${signer.address}`} target="_blank" rel="noreferrer">
          {t("wallet.fund")}
        </a>
      </Alert>
    );
  }
  if (status === "no-trustline") {
    return (
      <Alert tone="warn">
        <p>{t("wallet.noUsdc")}</p>
        <Button
          className="mt-2"
          disabled={tx.state === "running"}
          onClick={async () => {
            const r = await run((onStage) => circleClient().addTrustline(signer, ASSET, { onStage }));
            if (r) await recheck();
          }}
        >
          {tx.state === "running" ? t("wallet.addingUsdc") : t("wallet.addUsdc")}
        </Button>
        <TxStatus tx={tx} />
      </Alert>
    );
  }
  return (
    <div className="text-sm text-stone-700">
      <p>{t("wallet.balance", { amount: usdc(balance) })}</p>
      {need !== undefined && balance < need ? (
        <Alert tone="warn">
          <p>{t("wallet.lowBalance", { amount: usdc(need), have: usdc(balance) })}</p>
          <a className="underline" href="https://faucet.circle.com/" target="_blank" rel="noreferrer">
            {t("wallet.getTestUsdc")}
          </a>
        </Alert>
      ) : null}
    </div>
  );
}
