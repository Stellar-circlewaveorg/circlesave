"use client";

import { useEffect, useState } from "react";
import { explorerTx, type Circle, type CircleEvent, type RoundRecord } from "@circlesave/sdk";
import { circleClient, NETWORK } from "@/lib/config";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { shortAddress, usdc } from "@/lib/format";
import { Card, Spinner } from "@/components/ui";

/** Plain-language story of each settled round, from permanent on-chain history. */
export function Timeline({ circle, history, names }: { circle: Circle; history: RoundRecord[]; names: Map<string, string> }) {
  const { t, date } = useI18n();
  const who = (i: number) => names.get(circle.members[i]?.address ?? "") ?? `#${i + 1}`;
  return (
    <Card labelledBy="timeline">
      <h2 id="timeline" className="text-lg font-semibold">{t("circle.timeline")}</h2>
      <p className="mb-3 text-sm text-stone-600">{t("circle.timelineLead")}</p>
      {history.length === 0 ? <p className="text-stone-600">{t("circle.timelineEmpty")}</p> : null}
      <ol className="space-y-4">
        {history.map((r) => (
          <li key={r.round} className="border-l-4 border-emerald-600 pl-3">
            <h3 className="font-semibold">
              {t("common.round", { n: r.round })}{" "}
              <span className="text-sm font-normal text-stone-600">
                · {date(Number(r.settledAt))} · {t("circle.tl_pot", { amount: usdc(r.pot) })}
              </span>
            </h3>
            <ul className="mt-1 space-y-1 text-stone-800">
              {r.paid.length > 0 ? <li>{t("circle.tl_paid", { names: r.paid.map(who).join(", ") })}</li> : null}
              {r.covered.map((i) => (
                <li key={`c${i}`}>{t("circle.tl_covered", { name: who(i) })}</li>
              ))}
              {r.removed.map((i) => (
                <li key={`r${i}`}>{t("circle.tl_removed", { name: who(i) })}</li>
              ))}
              {r.recipient === null ? (
                <li>{t("circle.tl_refunded")}</li>
              ) : (
                <>
                  <li className="font-medium">{t("circle.tl_payout", { name: who(r.recipient), payout: usdc(r.payout) })}</li>
                  {r.heldBack > 0n ? <li>{t("circle.tl_heldBack", { name: who(r.recipient), held: usdc(r.heldBack) })}</li> : null}
                  {!r.delivered ? <li>{t("circle.tl_undelivered", { name: who(r.recipient) })}</li> : null}
                </>
              )}
            </ul>
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Recent transactions that the RPC node still keeps, each linked to the explorer. */
export function Activity({ circle, names }: { circle: Circle; names: Map<string, string> }) {
  const { t, date } = useI18n();
  const [events, setEvents] = useState<CircleEvent[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    circleClient()
      .getCircleEvents(circle.id)
      .then((r) => {
        if (alive) setEvents([...r.events].reverse());
      })
      .catch(() => {
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [circle.id, circle.round, circle.status]);
  const actor = (e: CircleEvent) => {
    const a = (e.data.member ?? e.data.organizer) as string | undefined;
    return a ? (names.get(a) ?? shortAddress(a)) : "";
  };
  return (
    <Card labelledBy="activity">
      <h2 id="activity" className="text-lg font-semibold">{t("circle.activity")}</h2>
      <p className="mb-3 text-sm text-stone-600">{t("circle.activityLead")}</p>
      {failed ? <p className="text-stone-600">{t("common.networkError")}</p> : null}
      {!events && !failed ? <Spinner label={t("common.loading")} /> : null}
      {events && events.length === 0 ? <p className="text-stone-600">{t("circle.activityEmpty")}</p> : null}
      {events && events.length > 0 ? (
        <ul className="divide-y divide-stone-100 text-sm">
          {events.map((e) => (
            <li key={e.id} className="flex flex-col py-2 sm:flex-row sm:justify-between sm:gap-3">
              <span>
                {t(`circle.ev_${e.name}` as MessageKey, {
                  actor: actor(e),
                  amount: typeof e.data.amount === "bigint" ? usdc(e.data.amount) : "",
                })}
              </span>
              <a className="shrink-0 text-emerald-800 underline" href={explorerTx(NETWORK, e.txHash)} target="_blank" rel="noreferrer">
                {date(Math.floor(new Date(e.at).getTime() / 1000))}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
