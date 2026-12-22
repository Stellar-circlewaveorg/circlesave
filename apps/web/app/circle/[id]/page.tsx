"use client";

import { useParams } from "next/navigation";
import { explorerContract } from "@circlesave/sdk";
import { CONTRACT_ID, NETWORK, TOKEN, frequencyKey } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { useCircle } from "@/lib/hooks";
import { useWallet } from "@/lib/wallet";
import { parseId } from "@/lib/ids";
import { nameMap } from "@/lib/names";
import { usdc } from "@/lib/format";
import { Alert, Badge, Button, ErrorState, Loading } from "@/components/ui";
import { PageTitle } from "@/components/Prose";
import { Members } from "@/components/circle/Members";
import { Activity, Timeline } from "@/components/circle/Timeline";
import { ActiveActions, ClaimAction, FormingActions } from "@/components/circle/Actions";

const statusTone = { Forming: "amber", Active: "green", Completed: "sky", Cancelled: "stone" } as const;

export default function CirclePage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const id = parseId(params.id);
  const { load, refresh } = useCircle(id);
  const { signer } = useWallet();

  if (id === null) return <ErrorState message={t("circle.notFound", { id: params.id ?? "" })} />;
  if (load.state === "loading") return <Loading />;
  if (load.state === "error") return <ErrorState message={load.message} onRetry={refresh} />;
  const { circle, history } = load.data;
  if (!circle) return <ErrorState message={t("circle.notFound", { id: id.toString() })} />;

  const names = nameMap(circle);
  const fk = frequencyKey(Number(circle.roundSecs));
  const frequency = fk ? t(`circle.frequency_${fk}`) : t("circle.frequency_custom", { hours: Number(circle.roundSecs) / 3600 });
  const props = { circle, signer, names, frequency, onDone: refresh };

  return (
    <div className="space-y-4">
      <div>
        <PageTitle title={t("circle.title", { id: circle.id.toString() })} />
        <div className="-mt-4 mb-2 flex flex-wrap items-center gap-2">
          <Badge tone={statusTone[circle.status]}>{t(`circle.status_${circle.status}`)}</Badge>
          <span className="text-stone-700">
            {t("circle.summary", { amount: usdc(circle.contribution), frequency, size: circle.size })}
          </span>
        </div>
        <p className="text-sm text-stone-600">
          {t("circle.verify")}{" "}
          <a className="underline" href={explorerContract(NETWORK, CONTRACT_ID)} target="_blank" rel="noreferrer">
            {t("circle.contract")}
          </a>
        </p>
        <div className="mt-2 flex items-center gap-3 text-sm text-stone-600">
          <span>{t("circle.updated", { time: new Date(load.updatedAt).toLocaleTimeString() })}</span>
          <Button variant="ghost" onClick={refresh}>
            {t("circle.refresh")}
          </Button>
        </div>
      </div>

      {circle.token !== TOKEN.contract ? (
        <Alert tone="warn" role="alert">
          {t("circle.otherToken", { token: circle.token })}
        </Alert>
      ) : (
        <>
          <ClaimAction {...props} />
          {circle.status === "Forming" ? <FormingActions {...props} /> : null}
          {circle.status === "Active" ? <ActiveActions {...props} /> : null}
        </>
      )}
      {circle.status === "Completed" ? <Alert tone="success">{t("circle.completedLead")}</Alert> : null}
      {circle.status === "Cancelled" ? <Alert tone="info">{t("circle.cancelledLead")}</Alert> : null}

      <Members circle={circle} names={names} />
      <Timeline circle={circle} history={history} names={names} />
      <Activity circle={circle} names={names} />
    </div>
  );
}
