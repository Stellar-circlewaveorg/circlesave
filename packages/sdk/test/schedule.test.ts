import { describe, expect, it } from "vitest";
import { atRisk, planCircle, quotePayout, upcomingDeadlines } from "../src/schedule.js";
import type { Circle, Member } from "../src/types.js";

const C = 100_000_000n;

function member(i: number, over: Partial<Member> = {}): Member {
  return {
    address: `G${i}`,
    order: i,
    status: "Active",
    collateral: 0n,
    paidThisRound: false,
    totalPaid: 0n,
    totalReceived: 0n,
    receivedRound: 0,
    claimable: 0n,
    ...over,
  };
}

function circle(members: Member[], over: Partial<Circle> = {}): Circle {
  return {
    id: 1n,
    organizer: "G0",
    token: "C",
    contribution: C,
    roundSecs: 3600n,
    size: members.length,
    status: "Active",
    inviteHash: new Uint8Array(32),
    members,
    round: 1,
    roundDeadline: 1_000_000n,
    ...over,
  };
}

describe("planCircle", () => {
  it("holds back what each recipient still owes beyond collateral", () => {
    const p = planCircle({ size: 4, contribution: C, roundSecs: 3600, startAt: 0 });
    expect(p.rounds.map((r) => r.heldBack)).toEqual([3n * C, 2n * C, C, 0n]);
    expect(p.rounds.map((r) => r.payout)).toEqual([C, 2n * C, 3n * C, 4n * C]);
    expect(p.rounds.map((r) => r.deadline)).toEqual([3600, 7200, 10800, 14400]);
    expect(p.endsAt).toBe(14400);
    // Everyone pays the same total and gets it all back by the end.
    for (const m of p.members) {
      expect(m.totalPaid).toBe(4n * C);
      expect(m.payout + m.heldBack).toBe(4n * C);
    }
  });
  it("uses collateral to reduce what is held", () => {
    const p = planCircle({ size: 3, contribution: C, roundSecs: 60, collateral: [C, 5n * C], startAt: 0 });
    expect(p.members[0].heldBack).toBe(C);
    expect(p.members[1].heldBack).toBe(0n);
    expect(p.members[1].maxLoss).toBe(C + 5n * C);
  });
});

describe("quotePayout mirrors the contract", () => {
  it("while forming, quotes against the full group", () => {
    const c = circle([member(0, { status: "Joined" })], { status: "Forming", size: 4, round: 0 });
    expect(quotePayout(c, "G0")).toEqual({ round: 1, pot: 4n * C, heldBack: 3n * C, payout: C, stillOwed: 3n * C });
  });
  it("matches the contract test 'adding_collateral_reduces_what_is_held_back'", () => {
    const ms = [0, 1, 2, 3].map((i) => member(i));
    ms[0].collateral = 2n * C;
    expect(quotePayout(circle(ms), "G0")).toMatchObject({ round: 1, heldBack: C, payout: 3n * C });
    ms[0].receivedRound = 1;
    ms[0].collateral = 3n * C;
    const later = circle(ms, { round: 2 });
    expect(quotePayout(later, "G0").round).toBe(0);
    expect(quotePayout(later, "G3")).toMatchObject({ round: 4, heldBack: 0n, payout: 4n * C });
  });
  it("skips removed members", () => {
    const ms = [0, 1, 2, 3].map((i) => member(i));
    ms[0].receivedRound = 1;
    ms[1].status = "Removed";
    const c = circle(ms, { round: 2 });
    expect(quotePayout(c, "G2")).toMatchObject({ round: 2, pot: 3n * C, stillOwed: C });
    expect(quotePayout(c, "G1").round).toBe(0);
  });
  it("is empty for strangers and closed circles", () => {
    const c = circle([member(0), member(1)]);
    expect(quotePayout(c, "nobody").round).toBe(0);
    expect(quotePayout({ ...c, status: "Completed" }, "G0").round).toBe(0);
  });
});

describe("upcomingDeadlines and atRisk", () => {
  it("lists one deadline per member still waiting", () => {
    const ms = [0, 1, 2].map((i) => member(i));
    ms[0].receivedRound = 1;
    const d = upcomingDeadlines(circle(ms, { round: 2, roundDeadline: 7200n }));
    expect(d).toEqual([
      { round: 2, deadline: 7200 },
      { round: 3, deadline: 10800 },
    ]);
  });
  it("counts paid money and collateral as at risk until the member receives", () => {
    const ms = [member(0, { totalPaid: 2n * C, collateral: C }), member(1, { receivedRound: 1, totalPaid: C })];
    const c = circle(ms);
    expect(atRisk(c, "G0")).toBe(3n * C);
    expect(atRisk(c, "G1")).toBe(0n);
  });
});
