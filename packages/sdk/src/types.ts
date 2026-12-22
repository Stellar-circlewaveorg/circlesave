/** Amounts are in the token's smallest unit (stroops: 7 decimals for USDC and XLM). */
export type Amount = bigint;

export type CircleStatus = "Forming" | "Active" | "Completed" | "Cancelled";
export type MemberStatus = "Joined" | "Active" | "Removed";

export interface Member {
  address: string;
  /** Position in the payout order, from 0. */
  order: number;
  status: MemberStatus;
  collateral: Amount;
  paidThisRound: boolean;
  totalPaid: Amount;
  totalReceived: Amount;
  /** Round in which the member received the pot; 0 if not yet. */
  receivedRound: number;
  claimable: Amount;
}

export interface Circle {
  id: bigint;
  organizer: string;
  token: string;
  contribution: Amount;
  roundSecs: bigint;
  size: number;
  status: CircleStatus;
  inviteHash: Uint8Array;
  /** Members in payout order. */
  members: Member[];
  /** Current round from 1; 0 while forming. */
  round: number;
  /** Unix seconds; 0 while forming. */
  roundDeadline: bigint;
}

export interface RoundRecord {
  round: number;
  settledAt: bigint;
  paid: number[];
  covered: number[];
  removed: number[];
  /** Member position of the recipient; null if the round was refunded. */
  recipient: number | null;
  pot: Amount;
  heldBack: Amount;
  payout: Amount;
  delivered: boolean;
}

export interface PayoutQuote {
  round: number;
  pot: Amount;
  heldBack: Amount;
  payout: Amount;
  stillOwed: Amount;
}

export interface Terms {
  circleId: bigint;
  token: string;
  contribution: Amount;
  roundSecs: bigint;
  size: number;
  order: string[];
}

export interface TxResult<T = unknown> {
  hash: string;
  ledger: number;
  returnValue: T;
}
