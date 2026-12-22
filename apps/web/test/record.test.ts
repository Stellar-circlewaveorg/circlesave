import { describe, expect, it } from "vitest";
import type { Circle, Member, RoundRecord } from "@circlesave/sdk";
import { computeRecord } from "../lib/record";

const A = "GA".padEnd(56, "A");
const B = "GB".padEnd(56, "B");

const member = (address: string, order: number, over: Partial<Member> = {}): Member => ({
  address,
  order,
  status: "Active",
  collateral: 0n,
  paidThisRound: false,
  totalPaid: 0n,
  totalReceived: 0n,
  receivedRound: 0,
  claimable: 0n,
  ...over,
});

const circle = (id: bigint, status: Circle["status"], members: Member[]): Circle => ({
  id,
  organizer: A,
  token: "C",
  contribution: 10n,
  roundSecs: 3600n,
  size: members.length,
  status,
  inviteHash: new Uint8Array(32),
  members,
  round: 0,
  roundDeadline: 0n,
});

const round = (n: number, paid: number[], covered: number[] = []): RoundRecord => ({
  round: n,
  settledAt: 0n,
  paid,
  covered,
  removed: [],
  recipient: 0,
  pot: 0n,
  heldBack: 0n,
  payout: 0n,
  delivered: true,
});

describe("computeRecord", () => {
  it("counts on-time and covered payments by the member's position", () => {
    const c = circle(1n, "Completed", [member(A, 0), member(B, 1, { collateral: 5n, claimable: 7n })]);
    const r = computeRecord(B, [{ id: 1n, circle: c, history: [round(1, [0, 1]), round(2, [0], [1])] }]);
    expect(r).toEqual({ completed: 1, onTime: 1, covered: 1, held: 5n, toCollect: 7n });
  });

  it("does not count a completed circle for a removed member", () => {
    const c = circle(2n, "Completed", [member(A, 0, { status: "Removed" }), member(B, 1)]);
    expect(computeRecord(A, [{ id: 2n, circle: c, history: [] }]).completed).toBe(0);
  });

  it("ignores circles the member left and missing circles", () => {
    const c = circle(3n, "Forming", [member(B, 0)]);
    const r = computeRecord(A, [
      { id: 3n, circle: c, history: [] },
      { id: 4n, circle: null, history: [] },
    ]);
    expect(r).toEqual({ completed: 0, onTime: 0, covered: 0, held: 0n, toCollect: 0n });
  });
});
