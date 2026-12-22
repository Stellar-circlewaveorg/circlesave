import { describe, expect, it, vi } from "vitest";
import { CircleError, FeeTooHighError, type Circle, type CircleClient, type Signer } from "@circlesave/sdk";
import { dueCircles, runKeeper } from "../src/keeper.js";

const circle = (id: number, status: Circle["status"], deadline: number): Circle => ({
  id: BigInt(id),
  organizer: "G",
  token: "C",
  contribution: 10n,
  roundSecs: 3600n,
  size: 2,
  status,
  inviteHash: new Uint8Array(32),
  members: [],
  round: status === "Active" ? 1 : 0,
  roundDeadline: BigInt(deadline),
});

describe("dueCircles", () => {
  it("keeps only running circles at or past their deadline", () => {
    const due = dueCircles(
      [circle(1, "Active", 100), circle(2, "Active", 101), circle(3, "Forming", 0), circle(4, "Completed", 50), null, circle(5, "Active", 99)],
      100,
    );
    expect(due.map((c) => c.id)).toEqual([1n, 5n]);
  });
});

describe("runKeeper", () => {
  const signer = { address: "G" } as Signer;

  function fakeClient(circles: Circle[], settle: (id: bigint) => Promise<{ hash: string }>) {
    return {
      circleCount: vi.fn(async () => BigInt(circles.length)),
      getCircles: vi.fn(async (ids: bigint[]) => ids.map((id) => circles[Number(id) - 1] ?? null)),
      settle: vi.fn(async (_s: Signer, id: bigint) => settle(id)),
    } as unknown as CircleClient & { settle: ReturnType<typeof vi.fn>; getCircles: ReturnType<typeof vi.fn> };
  }

  it("settles due circles, skips ones settled by someone else, and reports failures", async () => {
    const circles = [circle(1, "Active", 10), circle(2, "Active", 10), circle(3, "Active", 10), circle(4, "Active", 999), circle(5, "Active", 10)];
    const client = fakeClient(circles, async (id) => {
      if (id === 2n) throw new CircleError(18);
      if (id === 3n) throw new Error("rpc down");
      if (id === 5n) throw new FeeTooHighError(300n, 100n);
      return { hash: `h${id}` };
    });
    const r = await runKeeper(client, signer, { now: 100, batch: 3 });
    expect(r.scanned).toBe(5);
    expect(r.due).toBe(4);
    expect(r.deferred).toEqual([{ id: "5", fee: 300n }]);
    expect(r.settled).toEqual([{ id: "1", round: 1, hash: "h1" }]);
    expect(r.skipped).toEqual([{ id: "2", reason: "NotDue" }]);
    expect(r.failed).toEqual([{ id: "3", error: "rpc down" }]);
    expect(client.getCircles).toHaveBeenCalledTimes(2);
  });

  it("sends nothing in a dry run", async () => {
    const client = fakeClient([circle(1, "Active", 10)], async () => ({ hash: "x" }));
    const r = await runKeeper(client, signer, { now: 100, dryRun: true });
    expect(r.due).toBe(1);
    expect(client.settle).not.toHaveBeenCalled();
  });
});
