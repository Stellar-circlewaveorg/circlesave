"use client";

import type { Plan } from "@circlesave/sdk";
import { useI18n } from "@/lib/i18n";
import { usdc } from "@/lib/format";

/** Turn-by-turn schedule. Highlights `mine` (a 0-based position) if given. */
export function ScheduleTable({ plan, names, mine, caption }: { plan: Plan; names?: string[]; mine?: number; caption: string }) {
  const { t, date } = useI18n();
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-stone-300 text-stone-600">
            <th scope="col" className="py-2 pr-2 font-medium">{t("create.colTurn")}</th>
            <th scope="col" className="py-2 pr-2 font-medium">{t("create.colWhen")}</th>
            <th scope="col" className="py-2 pr-2 text-right font-medium">{t("create.colGets")}</th>
            <th scope="col" className="py-2 text-right font-medium">{t("create.colHeld")}</th>
          </tr>
        </thead>
        <tbody>
          {plan.rounds.map((r) => (
            <tr key={r.round} className={`border-b border-stone-100 ${mine === r.recipient ? "bg-emerald-50 font-medium" : ""}`}>
              <th scope="row" className="py-2 pr-2 font-normal">
                {names?.[r.recipient] ?? t("create.position", { n: r.recipient + 1 })}
              </th>
              <td className="py-2 pr-2">{date(r.deadline)}</td>
              <td className="py-2 pr-2 text-right tabular-nums">{usdc(r.payout)}</td>
              <td className="py-2 text-right tabular-nums">{usdc(r.heldBack)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
