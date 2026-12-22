"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { inviteHash, inviteLink, newInviteSecret, parseAmount, planCircle } from "@circlesave/sdk";
import { circleClient, FREQUENCIES, TOKEN, type FrequencyKey } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { useTx } from "@/lib/hooks";
import { useWallet } from "@/lib/wallet";
import { saveInvite } from "@/lib/invites";
import { usdc } from "@/lib/format";
import { Alert, Button, Card, CopyButton, Field, inputClass } from "@/components/ui";
import { PageTitle, H2 } from "@/components/Prose";
import { ScheduleTable } from "@/components/ScheduleTable";
import { TxStatus } from "@/components/TxStatus";
import { UsdcCheck } from "@/components/UsdcCheck";
import { QrCode } from "@/components/QrCode";

export default function CreatePage() {
  const { t } = useI18n();
  const { signer, connect } = useWallet();
  const [amount, setAmount] = useState("10");
  const [size, setSize] = useState("4");
  const [freq, setFreq] = useState<FrequencyKey>("week");
  const [touched, setTouched] = useState(false);
  const { tx, run } = useTx();
  const [created, setCreated] = useState<{ id: bigint; link: string } | null>(null);
  // Captured once so the preview dates stay put while the form is edited.
  const [startAt] = useState(() => Math.floor(Date.now() / 1000));

  const contribution = parseAmount(amount);
  const sizeNum = Number(size);
  const amountError = contribution === null || contribution <= 0n ? t("create.invalidAmount") : null;
  const sizeError = !Number.isInteger(sizeNum) || sizeNum < 2 || sizeNum > 20 ? t("create.invalidSize") : null;
  const roundSecs = FREQUENCIES.find((f) => f.key === freq)!.secs;

  const plan = useMemo(
    () => (amountError || sizeError ? null : planCircle({ size: sizeNum, contribution: contribution!, roundSecs, startAt })),
    [amountError, sizeError, sizeNum, contribution, roundSecs, startAt],
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (amountError || sizeError || !contribution) return;
    if (!signer) {
      await connect();
      return;
    }
    const s = signer;
    const secret = newInviteSecret();
    const r = await run((onStage) =>
      circleClient().create(
        s,
        { token: TOKEN.contract, contribution, roundSecs: BigInt(roundSecs), size: sizeNum, inviteHash: inviteHash(secret) },
        { onStage },
      ),
    );
    if (r) {
      const link = inviteLink(window.location.origin, r.returnValue, secret);
      saveInvite(r.returnValue, link);
      setCreated({ id: r.returnValue, link });
    }
  }

  if (created) {
    return (
      <div className="space-y-4">
        <PageTitle title={t("create.createdTitle")} lead={t("create.createdLead")} />
        <Card>
          <p className="break-all rounded-lg bg-stone-100 p-3 font-mono text-sm">{created.link}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton text={created.link} />
            <Link href={`/circle/${created.id}`} className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 font-medium text-white hover:bg-emerald-800">
              {t("create.openCircle")}
            </Link>
          </div>
          <div className="mt-4">
            <QrCode value={created.link} label={t("create.qrLabel")} />
          </div>
        </Card>
        <Alert tone="warn">{t("create.secretWarning")}</Alert>
        <Alert tone="info">{t("create.saveWarning")}</Alert>
        <p className="text-sm text-stone-700">{t("create.collateralNote")}</p>
      </div>
    );
  }

  return (
    <div>
      <PageTitle title={t("create.title")} lead={t("create.lead")} />
      <form onSubmit={submit} noValidate className="space-y-5">
        <Card className="space-y-4">
          <Field id="amount" label={t("create.amount")} help={t("create.amountHelp")} error={touched || amount ? amountError : null}>
            <input
              id="amount"
              inputMode="decimal"
              autoComplete="off"
              className={inputClass}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-invalid={!!amountError}
              aria-describedby="amount-help"
            />
          </Field>
          <Field id="size" label={t("create.size")} help={t("create.sizeHelp")} error={sizeError}>
            <input
              id="size"
              type="number"
              min={2}
              max={20}
              className={inputClass}
              value={size}
              onChange={(e) => setSize(e.target.value)}
              aria-invalid={!!sizeError}
              aria-describedby="size-help"
            />
          </Field>
          <Field id="freq" label={t("create.frequency")}>
            <select id="freq" className={inputClass} value={freq} onChange={(e) => setFreq(e.target.value as FrequencyKey)}>
              {FREQUENCIES.map((f) => (
                <option key={f.key} value={f.key}>
                  {t(`create.freq_${f.key}`)}
                </option>
              ))}
            </select>
          </Field>
        </Card>

        {plan ? (
          <Card labelledBy="preview">
            <H2 id="preview">{t("create.preview")}</H2>
            <p className="mb-3 text-sm text-stone-600">{t("create.previewLead")}</p>
            <ScheduleTable
              plan={plan}
              caption={t("create.preview")}
              names={plan.members.map((m) => (m.position === 0 ? t("create.positionYou") : t("create.position", { n: m.position + 1 })))}
              mine={0}
            />
            <p className="mt-3 font-medium">{t("create.totals", { total: usdc(plan.members[0].totalPaid) })}</p>
            <p className="mt-1 text-sm text-stone-600">{t("create.heldExplain")}</p>
          </Card>
        ) : null}

        <UsdcCheck />
        <div>
          <Button type="submit" disabled={tx.state === "running"} className="w-full sm:w-auto">
            {t("create.submit")}
          </Button>
          <p className="mt-2 text-sm text-stone-600">{t("stages.fee")}</p>
          <TxStatus tx={tx} />
        </div>
      </form>
    </div>
  );
}
