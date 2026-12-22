"use client";

import type { Circle } from "@circlesave/sdk";
import { useI18n } from "@/lib/i18n";
import { usdc } from "@/lib/format";
import { Address } from "@/components/Address";
import { Badge, Card } from "@/components/ui";

export function Members({ circle, names }: { circle: Circle; names: Map<string, string> }) {
  const { t } = useI18n();
  const active = circle.status === "Active";
  const open = circle.status === "Forming" || active;
  // Turn number for each member still waiting, in order.
  const turns = new Map<string, number>();
  let next = circle.round || 1;
  for (const m of circle.members) {
    if (m.status !== "Removed" && m.receivedRound === 0) turns.set(m.address, next++);
  }
  return (
    <Card labelledBy="members">
      <h2 id="members" className="text-lg font-semibold">{t("circle.members")}</h2>
      <p className="mb-3 text-sm text-stone-600">{t("circle.membersLead")}</p>
      <ol className="divide-y divide-stone-100">
        {circle.members.map((m, i) => {
          const turn = turns.get(m.address);
          return (
            <li key={m.address} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <span className="mr-2 text-stone-500">{i + 1}.</span>
                <Address address={m.address} name={names.get(m.address)} />
                {m.address === circle.organizer ? <span className="ml-2 text-xs text-stone-500">{t("circle.organizer")}</span> : null}
                <div className="mt-1 flex flex-wrap gap-1">
                  {m.status === "Removed" ? (
                    <Badge tone="red">{t("circle.memberStatus_Removed")}</Badge>
                  ) : circle.status === "Forming" ? (
                    <Badge tone={m.status === "Active" ? "green" : "amber"}>{t(`circle.memberStatus_${m.status}`)}</Badge>
                  ) : null}
                  {active && m.status === "Active" ? (
                    <Badge tone={m.paidThisRound ? "green" : "stone"}>{m.paidThisRound ? t("circle.paid") : t("circle.notPaid")}</Badge>
                  ) : null}
                  {m.receivedRound > 0 ? <Badge tone="sky">{t("circle.received", { n: m.receivedRound })}</Badge> : null}
                  {open && turn !== undefined ? <Badge>{t("circle.waiting", { n: turn })}</Badge> : null}
                </div>
              </div>
              <ul className="grid grid-cols-2 gap-x-3 text-xs text-stone-600 sm:text-right">
                <li>{t("circle.totalPaid", { amount: usdc(m.totalPaid) })}</li>
                <li>{t("circle.totalReceived", { amount: usdc(m.totalReceived) })}</li>
                {m.collateral > 0n ? <li>{t("circle.collateralHeld", { amount: usdc(m.collateral) })}</li> : null}
                {m.claimable > 0n ? <li className="font-medium text-emerald-800">{t("circle.claimable", { amount: usdc(m.claimable) })}</li> : null}
              </ul>
            </li>
          );
        })}
        {circle.status === "Forming"
          ? Array.from({ length: circle.size - circle.members.length }, (_, k) => (
              <li key={`empty-${k}`} className="py-3 text-stone-500">
                <span className="mr-2">{circle.members.length + k + 1}.</span>
                {t("circle.emptySeat")}
              </li>
            ))
          : null}
      </ol>
    </Card>
  );
}
