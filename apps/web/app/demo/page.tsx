"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { explorerTx } from "@circlesave/sdk";
import { DEPLOYMENT, NETWORK } from "@/lib/config";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { useCircle } from "@/lib/hooks";
import { nameMap } from "@/lib/names";
import { Alert, Button, Card, ErrorState, Loading } from "@/components/ui";
import { PageTitle } from "@/components/Prose";
import { Members } from "@/components/circle/Members";
import { Timeline } from "@/components/circle/Timeline";

const STEP_MS = 3500;

export default function DemoPage() {
  const { t, date } = useI18n();
  const demo = DEPLOYMENT.demo;
  const steps = demo?.steps ?? [];
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const stepRef = useRef<HTMLParagraphElement>(null);
  const id = demo ? BigInt(demo.circleId) : null;
  const { load, refresh } = useCircle(id);

  useEffect(() => {
    if (!playing) return;
    if (i >= steps.length - 1) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setI((n) => n + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, i, steps.length]);

  if (!demo || steps.length === 0) {
    return (
      <div>
        <PageTitle title={t("demo.title")} />
        <Alert>{t("demo.notDeployed")}</Alert>
      </div>
    );
  }

  const actor = (a: string) => (a === "keeper" ? t("demo.keeper") : a);
  const step = steps[i];
  const known = ["create", "join", "confirm", "start", "contribute", "settle", "claim"];
  const kind = known.includes(step.kind) ? step.kind : "settle";

  return (
    <div className="space-y-4">
      <PageTitle title={t("demo.title")} lead={t("demo.lead")} />
      <p className="text-sm text-stone-600">{t("demo.noWallet")}</p>
      {!demo.completedAt ? <Alert>{t("demo.inProgress")}</Alert> : null}

      <Card labelledBy="player">
        <h2 id="player" className="sr-only">
          {t("demo.title")}
        </h2>
        <p ref={stepRef} className="scroll-mt-4 text-sm text-stone-600" aria-live="polite">
          {t("demo.step", { n: i + 1, total: steps.length })}
          {step.round ? ` · ${t("common.round", { n: step.round })}` : ""}
          {` · ${date(Math.floor(Date.parse(step.at) / 1000))}`}
        </p>
        <p className="mt-1 text-xl font-semibold">
          {actor(step.actor)} — {t(`demo.kind_${kind}` as MessageKey)}
        </p>
        <p className="mt-2 text-stone-800">{t(`demo.explain_${kind}` as MessageKey)}</p>
        <p className="mt-2 text-sm">
          <a className="underline" href={explorerTx(NETWORK, step.hash)} target="_blank" rel="noreferrer">
            {t("common.viewTx")}
          </a>{" "}
          <span className="font-mono text-xs text-stone-500">{step.hash.slice(0, 16)}…</span>
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setI((n) => Math.max(0, n - 1))} disabled={i === 0}>
            {t("demo.prev")}
          </Button>
          {i < steps.length - 1 ? (
            <Button onClick={() => setPlaying((p) => !p)}>{playing ? t("demo.pause") : t("demo.play")}</Button>
          ) : (
            <Button
              onClick={() => {
                setI(0);
                setPlaying(true);
              }}
            >
              {t("demo.restart")}
            </Button>
          )}
          <Button variant="secondary" onClick={() => setI((n) => Math.min(steps.length - 1, n + 1))} disabled={i >= steps.length - 1}>
            {t("demo.next")}
          </Button>
        </div>
        <ol className="mt-4 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
          {steps.map((s, n) => (
            <li key={s.hash}>
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setI(n);
                  stepRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                aria-current={n === i ? "step" : undefined}
                className={`w-full rounded px-2 py-1 text-left ${n === i ? "bg-emerald-100 font-semibold" : n < i ? "text-stone-500" : ""} hover:bg-stone-100`}
              >
                {n + 1}. {actor(s.actor)} — {t(`demo.kind_${known.includes(s.kind) ? s.kind : "settle"}` as MessageKey)}
                {s.round ? ` (${t("common.round", { n: s.round })})` : ""}
              </button>
            </li>
          ))}
        </ol>
      </Card>

      <h2 className="text-xl font-semibold">{t("demo.live")}</h2>
      {load.state === "loading" ? <Loading /> : null}
      {load.state === "error" ? <ErrorState message={load.message} onRetry={refresh} /> : null}
      {load.state === "ready" && load.data.circle ? (
        <>
          <Members circle={load.data.circle} names={nameMap(load.data.circle)} />
          <Timeline circle={load.data.circle} history={load.data.history} names={nameMap(load.data.circle)} />
        </>
      ) : null}
      <Link className="inline-block underline" href={`/circle/${demo.circleId}`}>
        {t("demo.openCircle")}
      </Link>
    </div>
  );
}
