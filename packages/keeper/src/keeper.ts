import { CircleError, FeeTooHighError, type Circle, type CircleClient, type Signer } from "@circlesave/sdk";

/** Circles whose current round can be settled now: running, and past the deadline. */
export function dueCircles(circles: (Circle | null)[], now: number): Circle[] {
  return circles.filter((c): c is Circle => !!c && c.status === "Active" && Number(c.roundDeadline) <= now);
}

export interface KeeperResult {
  scanned: number;
  due: number;
  settled: { id: string; round: number; hash: string }[];
  /** Someone else settled first, or the round closed by a final payment: nothing to do. */
  skipped: { id: string; reason: string }[];
  /** The network fee was above maxFee; left for a later run (or anyone else) to settle. */
  deferred: { id: string; fee: bigint }[];
  failed: { id: string; error: string }[];
}

export interface KeeperOptions {
  dryRun?: boolean;
  /** Unix seconds; defaults to this machine's clock. A round settled a few seconds early is skipped as NotDue. */
  now?: number;
  batch?: number;
  /** Most the keeper pays for one settlement, in stroops. */
  maxFee?: bigint;
  log?: (line: string) => void;
}

/** Scan every circle on the contract and settle each one that is due. */
export async function runKeeper(client: CircleClient, signer: Signer, opts: KeeperOptions = {}): Promise<KeeperResult> {
  const log = opts.log ?? (() => {});
  const batch = opts.batch ?? 50;
  const count = Number(await client.circleCount());
  const now = opts.now ?? Math.floor(Date.now() / 1000);
  const result: KeeperResult = { scanned: count, due: 0, settled: [], skipped: [], deferred: [], failed: [] };

  for (let start = 1; start <= count; start += batch) {
    const ids: bigint[] = [];
    for (let i = start; i < start + batch && i <= count; i++) ids.push(BigInt(i));
    const due = dueCircles(await client.getCircles(ids), now);
    result.due += due.length;
    for (const c of due) {
      const id = c.id.toString();
      if (opts.dryRun) {
        log(`circle ${id}: round ${c.round} is due (dry run, not settling)`);
        continue;
      }
      try {
        const r = await client.settle(signer, c.id, { maxFee: opts.maxFee });
        result.settled.push({ id, round: c.round, hash: r.hash });
        log(`circle ${id}: settled round ${c.round} in ${r.hash}`);
      } catch (e) {
        if (e instanceof FeeTooHighError) {
          result.deferred.push({ id, fee: e.fee });
          log(`circle ${id}: network fee ${e.fee} stroops is above the limit of ${e.limit}; left for later`);
        } else if (e instanceof CircleError && (e.errorName === "NotDue" || e.errorName === "NotActive")) {
          result.skipped.push({ id, reason: e.errorName });
          log(`circle ${id}: ${e.errorName}, skipped`);
        } else {
          const error = e instanceof Error ? e.message : String(e);
          result.failed.push({ id, error });
          log(`circle ${id}: FAILED ${error}`);
        }
      }
    }
  }
  return result;
}
