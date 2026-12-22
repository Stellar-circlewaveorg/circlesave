import type { Circle, RoundRecord } from "@circlesave/sdk";

export interface Entry {
  id: bigint;
  circle: Circle | null;
  history: RoundRecord[];
}

/** The member's record, computed only from on-chain circle state and round history. */
export function computeRecord(address: string, entries: Entry[]) {
  let completed = 0;
  let onTime = 0;
  let covered = 0;
  let held = 0n;
  let toCollect = 0n;
  for (const { circle, history } of entries) {
    if (!circle) continue;
    const idx = circle.members.findIndex((m) => m.address === address);
    if (idx < 0) continue;
    const me = circle.members[idx];
    if (circle.status === "Completed" && me.status !== "Removed") completed++;
    for (const r of history) {
      if (r.paid.includes(idx)) onTime++;
      if (r.covered.includes(idx)) covered++;
    }
    held += me.collateral;
    toCollect += me.claimable;
  }
  return { completed, onTime, covered, held, toCollect };
}

