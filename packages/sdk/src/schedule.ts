import type { Circle, PayoutQuote } from "./types.js";

export interface PlannedRound {
  round: number;
  /** Member position that receives in this round. */
  recipient: number;
  /** Unix seconds of the round deadline. */
  deadline: number;
  pot: bigint;
  heldBack: bigint;
  payout: bigint;
}

export interface MemberPlan {
  position: number;
  /** Round in which this member receives. */
  round: number;
  /** Total this member pays over the whole circle if everyone pays. */
  totalPaid: bigint;
  /** Paid out at their turn. */
  payout: bigint;
  /** Held back at their turn; returned when the circle completes. */
  heldBack: bigint;
  /** Their collateral, returned at the end. */
  collateral: bigint;
  /** Most they can lose if they stop paying before their turn. */
  maxLoss: bigint;
}

export interface Plan {
  rounds: PlannedRound[];
  members: MemberPlan[];
  /** Unix seconds of the last deadline. */
  endsAt: number;
}

export interface PlanInput {
  size: number;
  contribution: bigint;
  roundSecs: number;
  /** Collateral per position; missing entries count as 0. */
  collateral?: bigint[];
  /** Unix seconds when the circle starts. Defaults to now. */
  startAt?: number;
}

const max0 = (x: bigint) => (x < 0n ? 0n : x);

/**
 * The schedule if every member pays every round: the rule from the contract
 * (`held_back = max(0, still_owed - collateral)`) applied to each turn.
 */
export function planCircle(input: PlanInput): Plan {
  const { size, contribution: c, roundSecs } = input;
  const start = input.startAt ?? Math.floor(Date.now() / 1000);
  const col = (i: number) => input.collateral?.[i] ?? 0n;
  const pot = c * BigInt(size);
  const rounds: PlannedRound[] = [];
  const members: MemberPlan[] = [];
  for (let i = 0; i < size; i++) {
    const stillOwed = c * BigInt(size - 1 - i);
    const heldBack = max0(stillOwed - col(i));
    const payout = pot - heldBack;
    rounds.push({
      round: i + 1,
      recipient: i,
      deadline: start + roundSecs * (i + 1),
      pot,
      heldBack,
      payout,
    });
    members.push({
      position: i,
      round: i + 1,
      totalPaid: pot,
      payout,
      heldBack,
      collateral: col(i),
      maxLoss: c * BigInt(i) + col(i),
    });
  }
  return { rounds, members, endsAt: start + roundSecs * size };
}

/**
 * Mirror of the contract's `quote_payout`: what `member` would receive at
 * their turn if every remaining member pays from now on.
 */
export function quotePayout(circle: Circle, member: string): PayoutQuote {
  const none: PayoutQuote = { round: 0, pot: 0n, heldBack: 0n, payout: 0n, stillOwed: 0n };
  const i = circle.members.findIndex((m) => m.address === member);
  if (i < 0 || circle.status === "Completed" || circle.status === "Cancelled") return none;
  const forming = circle.status === "Forming";
  const waiting = (j: number) =>
    forming || (circle.members[j].status === "Active" && circle.members[j].receivedRound === 0);
  if (!waiting(i)) return none;
  let ahead = 0;
  let behind = 0;
  let paying = 0;
  circle.members.forEach((m, j) => {
    if (forming || m.status === "Active") paying++;
    if (waiting(j)) {
      if (j < i) ahead++;
      else if (j > i) behind++;
    }
  });
  if (forming) {
    paying = circle.size;
    behind = circle.size - 1 - i;
  }
  const c = circle.contribution;
  const pot = c * BigInt(paying);
  const stillOwed = c * BigInt(behind);
  const heldBack = max0(stillOwed - circle.members[i].collateral);
  const first = circle.round === 0 ? 1 : circle.round;
  return { round: first + ahead, pot, heldBack, payout: pot - heldBack, stillOwed };
}

/**
 * Expected deadline of each remaining round of an active circle, assuming
 * each round settles on time (the contract keeps the schedule).
 */
export function upcomingDeadlines(circle: Circle): { round: number; deadline: number }[] {
  if (circle.status !== "Active") return [];
  const waiting = circle.members.filter((m) => m.status === "Active" && m.receivedRound === 0).length;
  const out = [];
  for (let k = 0; k < waiting; k++) {
    out.push({
      round: circle.round + k,
      deadline: Number(circle.roundDeadline) + Number(circle.roundSecs) * k,
    });
  }
  return out;
}

/** Most a member can still lose: what they paid plus collateral, until they receive. */
export function atRisk(circle: Circle, member: string): bigint {
  const m = circle.members.find((x) => x.address === member);
  if (!m || m.receivedRound > 0 || m.status === "Removed") return 0n;
  return m.totalPaid + m.collateral;
}
