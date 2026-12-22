"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { equalBytes, inviteHash, parseAmount, planCircle, secretFromFragment } from "@circlesave/sdk";
import { circleClient, frequencyKey, TOKEN } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { useCircle, useTx } from "@/lib/hooks";
import { useWallet } from "@/lib/wallet";
import { usdc, duration } from "@/lib/format";
import { Alert, Button, Card, ErrorState, Field, Loading, inputClass } from "@/components/ui";
import { PageTitle } from "@/components/Prose";
import { Address } from "@/components/Address";
import { TxStatus } from "@/components/TxStatus";
import { UsdcCheck } from "@/components/UsdcCheck";
import { parseId } from "@/lib/ids";

export default function JoinPage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const id = parseId(params.id);
  const { load, refresh } = useCircle(id);
  const { signer, address, connect } = useWallet();
  const [secret, setSecret] = useState<Uint8Array | null | undefined>(undefined);
  const [collateral, setCollateral] = useState("0");
  const { tx, run } = useTx();

  useEffect(() => {
    // The secret lives in the URL fragment, which only the browser can read.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSecret(secretFromFragment(window.location.hash));
  }, []);

  const col = parseAmount(collateral);
  const circle = load.state === "ready" ? load.data.circle : null;
  const position = circle ? circle.members.length : 0;
  const plan = useMemo(() => {
    if (!circle || col === null) return null;
    const collaterals = circle.members.map((m) => m.collateral);
    collaterals[position] = col;
    return planCircle({ size: circle.size, contribution: circle.contribution, roundSecs: Number(circle.roundSecs), collateral: collaterals });
  }, [circle, col, position]);

  if (id === null) return <ErrorState message={t("join.notFound")} />;
  if (load.state === "loading" || secret === undefined) return <Loading />;
  if (load.state === "error") return <ErrorState message={load.message} onRetry={refresh} />;
  if (!circle) return <ErrorState message={t("join.notFound")} />;
  if (circle.token !== TOKEN.contract) return <ErrorState message={t("circle.otherToken", { token: circle.token })} />;

  const fk = frequencyKey(Number(circle.roundSecs));
  const frequency = fk ? t(`circle.frequency_${fk}`) : duration(Number(circle.roundSecs));
  const isMember = !!address && circle.members.some((m) => m.address === address);
  const secretOk = secret !== null && equalBytes(inviteHash(secret), circle.inviteHash);
  const mine = plan?.members[position];

  return (
    <div className="space-y-4">
      <PageTitle title={t("join.title", { id: circle.id.toString() })} />
      <p className="text-stone-700">
        {t("join.invitedBy", { address: "" })}
        <Address address={circle.organizer} />
      </p>

      {!secretOk ? <Alert tone="error" role="alert">{t(secret === null ? "join.noSecret" : "errors.WrongSecret")}</Alert> : null}
      {circle.status !== "Forming" ? <Alert tone="warn">{t("join.notForming")}</Alert> : null}
      {circle.status === "Forming" && circle.members.length >= circle.size && !isMember ? <Alert tone="warn">{t("join.full")}</Alert> : null}
      {isMember ? (
        <Alert tone="success">
          {t("join.already")}{" "}
          <Link className="underline" href={`/circle/${circle.id}`}>
            {t("join.openCircle")}
          </Link>
        </Alert>
      ) : null}

      <Card labelledBy="terms">
        <h2 id="terms" className="mb-2 text-lg font-semibold">{t("join.termsTitle")}</h2>
        <ul className="list-inside list-disc space-y-1 text-stone-800">
          <li>{t("join.amountPer", { amount: usdc(circle.contribution), frequency })}</li>
          <li>{t("join.people", { n: circle.size })} · {t("join.spots", { n: circle.size - circle.members.length })}</li>
          <li>{t("join.yourTurn", { n: position + 1 })}</li>
        </ul>
      </Card>

      {secretOk && circle.status === "Forming" && !isMember && circle.members.length < circle.size ? (
        <Card className="space-y-4">
          <Field id="collateral" label={t("join.collateral")} help={t("join.collateralHelp")} error={col === null ? t("join.invalidCollateral") : null}>
            <input
              id="collateral"
              inputMode="decimal"
              className={inputClass}
              value={collateral}
              onChange={(e) => setCollateral(e.target.value)}
              aria-invalid={col === null}
              aria-describedby="collateral-help"
            />
          </Field>
          {mine ? (
            <>
              <p className="font-medium">{t("join.effect", { payout: usdc(mine.payout), held: usdc(mine.heldBack) })}</p>
              <Alert tone="warn">{t("join.maxLoss", { amount: usdc(mine.maxLoss) })}</Alert>
            </>
          ) : null}
          {signer ? (
            <>
              <UsdcCheck need={col ?? 0n} />
              <Button
                disabled={col === null || tx.state === "running"}
                onClick={async () => {
                  const r = await run((onStage) => circleClient().join(signer, circle.id, secret!, col!, { onStage }));
                  if (r) await refresh();
                }}
              >
                {t("join.submit")}
              </Button>
              <p className="text-sm text-stone-600">{t("stages.fee")}</p>
            </>
          ) : (
            <>
              <p>{t("wallet.needed")}</p>
              <Button onClick={connect}>{t("wallet.connect")}</Button>
            </>
          )}
          <TxStatus tx={tx} />
          {tx.state === "done" ? (
            <Alert tone="success">
              {t("join.joined")}{" "}
              <Link className="underline" href={`/circle/${circle.id}`}>
                {t("join.openCircle")}
              </Link>
            </Alert>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
