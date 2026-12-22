"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  buildIcs,
  parseAmount,
  planCircle,
  quotePayout,
  upcomingDeadlines,
  type Circle,
  type Signer,
  type Stage,
  type TxResult,
} from "@circlesave/sdk";
import { circleClient } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { useNow, useTx } from "@/lib/hooks";
import { loadInvite } from "@/lib/invites";
import { duration, usdc } from "@/lib/format";
import { Alert, Button, Card, CopyButton, Field, inputClass } from "@/components/ui";
import { TxStatus } from "@/components/TxStatus";
import { QrCode } from "@/components/QrCode";
import { UsdcCheck } from "@/components/UsdcCheck";

interface Props {
  circle: Circle;
  signer: Signer | null;
  names: Map<string, string>;
  frequency: string;
  onDone: () => void;
}

/** A button that runs one transaction and shows its progress. */
function TxAction({
  label,
  action,
  onDone,
  variant = "primary",
  disabled,
  children,
}: {
  label: string;
  action: (onStage: (s: Stage) => void) => Promise<TxResult<unknown>>;
  onDone: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  children?: ReactNode;
}) {
  const { tx, run } = useTx();
  return (
    <div>
      {children}
      <Button
        variant={variant}
        disabled={disabled || tx.state === "running"}
        onClick={async () => {
          if (await run(action)) onDone();
        }}
      >
        {label}
      </Button>
      <TxStatus tx={tx} />
    </div>
  );
}

function AddCollateral({ circle, signer, onDone }: { circle: Circle; signer: Signer; onDone: () => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const amount = parseAmount(value);
  const valid = amount !== null && amount > 0n;
  return (
    <Card labelledBy="collateral">
      <h2 id="collateral" className="text-lg font-semibold">{t("circle.addCollateral")}</h2>
      <p className="mb-3 text-sm text-stone-600">{t("circle.addCollateralLead")}</p>
      <div className="space-y-3">
        <Field id="add-collateral" label={t("circle.amountLabel")}>
          <input id="add-collateral" inputMode="decimal" className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <UsdcCheck need={valid ? amount : undefined} />
        <TxAction
          label={t("circle.add")}
          variant="secondary"
          disabled={!valid}
          onDone={() => {
            setValue("");
            onDone();
          }}
          action={(onStage) => circleClient().addCollateral(signer, circle.id, amount!, { onStage })}
        />
      </div>
    </Card>
  );
}

export function FormingActions({ circle, signer, names, frequency, onDone }: Props) {
  const { t, date } = useI18n();
  const me = signer ? circle.members.findIndex((m) => m.address === signer.address) : -1;
  const isOrganizer = signer?.address === circle.organizer;
  const full = circle.members.length === circle.size;
  const unconfirmed = circle.members.filter((m) => m.status !== "Active").length;
  const [invite, setInvite] = useState<string | null>(null);
  const [order, setOrder] = useState(circle.members.map((m) => m.address));
  const [agree, setAgree] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const orderKey = circle.members.map((m) => m.address).join();

  useEffect(() => {
    // Read the invite link saved by this browser when the circle was created.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setInvite(loadInvite(circle.id));
  }, [circle.id]);
  useEffect(() => {
    // Reset the editable order when the on-chain order changes.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrder(orderKey.split(","));
  }, [orderKey]);

  const plan = planCircle({
    size: circle.size,
    contribution: circle.contribution,
    roundSecs: Number(circle.roundSecs),
    collateral: circle.members.map((m) => m.collateral),
  });
  const mine = me >= 0 ? plan.members[me] : null;
  const move = (i: number, d: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setOrder(next);
  };

  return (
    <div className="space-y-4">
      {isOrganizer ? (
        <Card labelledBy="invite">
          <h2 id="invite" className="mb-2 text-lg font-semibold">{t("circle.invite")}</h2>
          {invite ? (
            <>
              <p className="break-all rounded-lg bg-stone-100 p-3 font-mono text-sm">{invite}</p>
              <div className="mt-2">
                <CopyButton text={invite} />
              </div>
              <div className="mt-3">
                <QrCode value={invite} label={t("create.qrLabel")} />
              </div>
              <div className="mt-3">
                <Alert tone="warn">{t("circle.inviteWarning")}</Alert>
              </div>
            </>
          ) : (
            <p className="text-sm text-stone-600">{t("circle.inviteMissing")}</p>
          )}
        </Card>
      ) : null}

      {isOrganizer && circle.members.length > 1 ? (
        <Card labelledBy="order">
          <h2 id="order" className="text-lg font-semibold">{t("circle.order")}</h2>
          <p className="mb-3 text-sm text-stone-600">{t("circle.orderLead")}</p>
          <ol className="mb-3 space-y-2">
            {order.map((a, i) => (
              <li key={a} className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 p-2">
                <span>
                  {i + 1}. {names.get(a)}
                </span>
                <span className="flex gap-1">
                  <Button variant="secondary" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("circle.moveUp", { name: names.get(a) ?? a })}>
                    ↑
                  </Button>
                  <Button variant="secondary" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={t("circle.moveDown", { name: names.get(a) ?? a })}>
                    ↓
                  </Button>
                </span>
              </li>
            ))}
          </ol>
          <TxAction
            label={t("circle.saveOrder")}
            variant="secondary"
            disabled={order.join() === orderKey || !signer}
            onDone={onDone}
            action={(onStage) => circleClient().setOrder(signer!, circle.id, order, { onStage })}
          />
        </Card>
      ) : null}

      {mine && signer ? (
        <Card labelledBy="terms" className="border-emerald-300">
          <h2 id="terms" className="text-lg font-semibold">{t("circle.termsTitle")}</h2>
          {!full ? (
            <p className="text-stone-700">{t("circle.termsWaitFull", { n: circle.members.length, size: circle.size })}</p>
          ) : (
            <>
              <p className="mb-3 text-sm text-stone-600">{t("circle.termsLead")}</p>
              <ul className="mb-3 list-inside list-disc space-y-1">
                <li>{t("circle.termsAmount", { amount: usdc(circle.contribution), frequency, rounds: circle.size, total: usdc(mine.totalPaid) })}</li>
                <li>{t("circle.termsTurn", { round: mine.round, date: date(plan.rounds[me].deadline) })}</li>
                <li>{t("circle.termsPayout", { payout: usdc(mine.payout), held: usdc(mine.heldBack) })}</li>
              </ul>
              <Alert tone="warn">{t("circle.termsMaxLoss", { amount: usdc(mine.maxLoss) })}</Alert>
              {circle.members[me].status === "Active" ? (
                <p className="mt-3 font-medium text-emerald-800">{t("circle.agreed")}</p>
              ) : (
                <div className="mt-3 space-y-3">
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" className="h-5 w-5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    {t("circle.termsCheckbox")}
                  </label>
                  <TxAction
                    label={t("circle.termsConfirm")}
                    disabled={!agree}
                    onDone={onDone}
                    action={(onStage) => circleClient().confirm(signer, circle, { onStage })}
                  />
                </div>
              )}
            </>
          )}
        </Card>
      ) : null}

      {full && unconfirmed === 0 ? (
        <Card labelledBy="start">
          <h2 id="start" className="text-lg font-semibold">{t("circle.start")}</h2>
          <p className="mb-3 text-sm text-stone-600">{t("circle.startLead")}</p>
          {signer ? (
            <TxAction label={t("circle.start")} onDone={onDone} action={(onStage) => circleClient().start(signer, circle.id, { onStage })} />
          ) : (
            <p>{t("wallet.needed")}</p>
          )}
        </Card>
      ) : full ? (
        <p className="text-stone-700">{t("circle.waitingConfirm", { n: unconfirmed })}</p>
      ) : null}

      {me >= 0 && signer ? <AddCollateral circle={circle} signer={signer} onDone={onDone} /> : null}

      {me >= 0 && signer && !isOrganizer ? (
        <Card labelledBy="leave">
          <h2 id="leave" className="text-lg font-semibold">{t("circle.leave")}</h2>
          <p className="mb-3 text-sm text-stone-600">{t("circle.leaveLead")}</p>
          <TxAction label={t("circle.leave")} variant="danger" onDone={onDone} action={(onStage) => circleClient().leave(signer, circle.id, { onStage })} />
        </Card>
      ) : null}

      {isOrganizer && signer ? (
        <Card labelledBy="cancel">
          <h2 id="cancel" className="text-lg font-semibold">{t("circle.cancel")}</h2>
          <p className="mb-3 text-sm text-stone-600">{t("circle.cancelLead")}</p>
          {cancelling ? (
            <TxAction label={t("circle.cancelConfirm")} variant="danger" onDone={onDone} action={(onStage) => circleClient().cancel(signer, circle.id, { onStage })} />
          ) : (
            <Button variant="danger" onClick={() => setCancelling(true)}>
              {t("circle.cancel")}
            </Button>
          )}
        </Card>
      ) : null}
    </div>
  );
}

export function ActiveActions({ circle, signer, names, onDone }: Props) {
  const { t, date } = useI18n();
  const now = useNow();
  const deadline = Number(circle.roundDeadline);
  const left = deadline - now;
  const me = signer ? circle.members.find((m) => m.address === signer.address) : undefined;
  const active = circle.members.filter((m) => m.status === "Active");
  const paid = active.filter((m) => m.paidThisRound).length;
  const recipient = circle.members.find((m) => m.status === "Active" && m.receivedRound === 0);
  const quote = me ? quotePayout(circle, me.address) : null;

  function downloadIcs() {
    const reminders = upcomingDeadlines(circle).map((d) => ({
      deadline: d.deadline,
      title: t("circle.calendarTitle", { amount: usdc(circle.contribution), id: circle.id.toString() }),
      description: t("circle.calendarBody", { round: d.round }),
      url: `${window.location.origin}/circle/${circle.id}`,
    }));
    const blob = new Blob([buildIcs(`circle-${circle.id}`, reminders)], { type: "text/calendar" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `circlesave-circle-${circle.id}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <Card labelledBy="round" className="border-emerald-300">
        <h2 id="round" className="text-lg font-semibold">{t("circle.roundTitle", { round: circle.round })}</h2>
        <dl className="mt-2 grid gap-1 text-stone-800">
          <div>
            <dt className="inline text-stone-600">{t("circle.deadline")}: </dt>
            <dd className="inline">{date(deadline)}</dd>
          </div>
          <div aria-live="polite" className="font-medium">
            {left > 0 ? t("circle.timeLeft", { time: duration(left) }) : t("circle.deadlinePassed")}
          </div>
          {recipient ? <div>{t("circle.recipient", { name: names.get(recipient.address) ?? "" })}</div> : null}
          <div>{t("circle.paidCount", { n: paid, total: active.length })}</div>
        </dl>

        {me && me.status === "Removed" ? <Alert tone="warn">{t("circle.removedYou")}</Alert> : null}

        {me && me.status === "Active" ? (
          <div className="mt-4 space-y-3">
            {me.paidThisRound ? (
              <p className="font-medium text-emerald-800">{t("circle.youPaid")}</p>
            ) : left > 0 ? (
              <>
                <UsdcCheck need={circle.contribution} />
                <TxAction
                  label={t("circle.pay", { amount: usdc(circle.contribution) })}
                  onDone={onDone}
                  action={(onStage) => circleClient().contribute(signer!, circle.id, { onStage })}
                >
                  <p className="mb-2 text-sm text-stone-600">{t("circle.payLead")}</p>
                </TxAction>
              </>
            ) : null}
            {quote && quote.round > 0 ? (
              <p className="text-sm text-stone-700">{t("circle.yourQuote", { round: quote.round, payout: usdc(quote.payout), held: usdc(quote.heldBack) })}</p>
            ) : null}
            <Button variant="secondary" onClick={downloadIcs}>
              {t("circle.calendar")}
            </Button>
          </div>
        ) : null}

        {left <= 0 ? (
          <div className="mt-4 space-y-2">
            <p className="text-sm text-stone-700">{t("circle.settleLead")}</p>
            {signer ? (
              <TxAction label={t("circle.settle")} onDone={onDone} action={(onStage) => circleClient().settle(signer, circle.id, { onStage })} />
            ) : (
              <p>{t("wallet.needed")}</p>
            )}
          </div>
        ) : null}
      </Card>
      {me && me.status === "Active" && signer ? <AddCollateral circle={circle} signer={signer} onDone={onDone} /> : null}
    </div>
  );
}

export function ClaimAction({ circle, signer, onDone }: Omit<Props, "names" | "frequency">) {
  const { t } = useI18n();
  const me = signer ? circle.members.find((m) => m.address === signer.address) : undefined;
  if (!me || me.claimable <= 0n || !signer) return null;
  return (
    <Card labelledBy="claim" className="border-emerald-400 bg-emerald-50">
      <h2 id="claim" className="text-lg font-semibold">{t("circle.claim", { amount: usdc(me.claimable) })}</h2>
      <p className="mb-3 text-sm">{circle.status === "Active" ? t("circle.claimFailedPayout") : t("circle.claimLead")}</p>
      <UsdcCheck />
      <TxAction label={t("circle.claim", { amount: usdc(me.claimable) })} onDone={onDone} action={(onStage) => circleClient().claim(signer, circle.id, { onStage })} />
    </Card>
  );
}
