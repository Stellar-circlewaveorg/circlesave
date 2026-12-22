"use client";

import Link from "next/link";
import { circleClient } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { usePolling } from "@/lib/hooks";
import { useWallet } from "@/lib/wallet";
import { usdc } from "@/lib/format";
import { Badge, Button, Card, ErrorState, Loading } from "@/components/ui";
import { PageTitle } from "@/components/Prose";
import { ClaimAction } from "@/components/circle/Actions";
import { computeRecord, type Entry } from "@/lib/record";

const statusTone = { Forming: "amber", Active: "green", Completed: "sky", Cancelled: "stone" } as const;


export default function MePage() {
  const { t } = useI18n();
  const { address, signer, connect, connecting } = useWallet();
  const { load, refresh } = usePolling<Entry[]>(
    async () => {
      if (!address) return [];
      const c = circleClient();
      const ids = await c.getMemberCircles(address);
      const circles = await c.getCircles(ids);
      const histories = await Promise.all(ids.map((id) => c.getHistory(id)));
      return ids.map((id, i) => ({ id, circle: circles[i], history: histories[i] })).reverse();
    },
    30_000,
    [address],
  );

  if (!address) {
    return (
      <div>
        <PageTitle title={t("me.title")} lead={t("me.lead")} />
        <Card>
          <p className="mb-3">{t("me.connect")}</p>
          <Button onClick={() => void connect()} disabled={connecting}>
            {t("wallet.connect")}
          </Button>
        </Card>
      </div>
    );
  }
  if (load.state === "loading") return <Loading />;
  if (load.state === "error") return <ErrorState message={load.message} onRetry={refresh} />;

  const entries = load.data;
  const rec = computeRecord(address, entries);
  const stats = [
    { label: t("me.completed"), value: String(rec.completed) },
    { label: t("me.onTime"), value: String(rec.onTime) },
    { label: t("me.covered"), value: String(rec.covered) },
    { label: t("me.held"), value: `${usdc(rec.held)} USDC` },
    { label: t("me.toCollect"), value: `${usdc(rec.toCollect)} USDC` },
  ];

  return (
    <div className="space-y-4">
      <PageTitle title={t("me.title")} lead={t("me.lead")} />
      <Card labelledBy="record">
        <h2 id="record" className="mb-3 text-lg font-semibold">{t("me.record")}</h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg bg-stone-100 p-3">
              <dt className="text-sm text-stone-600">{s.label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {entries.map(({ circle }) =>
        circle ? <ClaimAction key={`claim-${circle.id}`} circle={circle} signer={signer} onDone={refresh} /> : null,
      )}

      <Card labelledBy="circles">
        <h2 id="circles" className="mb-3 text-lg font-semibold">{t("me.circles")}</h2>
        {entries.length === 0 ? (
          <p className="text-stone-600">
            {t("me.empty")}{" "}
            <Link className="underline" href="/create">
              {t("nav.create")}
            </Link>
          </p>
        ) : (
          <ul className="divide-y divide-stone-200">
            {entries.map(({ id, circle }) => {
              const me = circle?.members.find((m) => m.address === address);
              return (
                <li key={id.toString()} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium">
                      {t("circle.title", { id: id.toString() })}{" "}
                      {circle ? <Badge tone={statusTone[circle.status]}>{t(`circle.status_${circle.status}`)}</Badge> : null}
                    </p>
                    <p className="text-sm text-stone-600">
                      {!circle || !me
                        ? t("me.left")
                        : `${circle.organizer === address ? t("me.role_organizer") : t("me.role_member")} · ${t(
                            `circle.memberStatus_${me.status}`,
                          )} · ${t("circle.totalPaid", { amount: usdc(me.totalPaid) })} · ${t("circle.totalReceived", {
                            amount: usdc(me.totalReceived),
                          })}`}
                    </p>
                  </div>
                  <Link className="rounded-lg border border-stone-300 px-3 py-1.5 font-medium hover:bg-stone-100" href={`/circle/${id}`}>
                    {t("me.open")}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
