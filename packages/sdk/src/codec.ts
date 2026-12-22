import { Address, nativeToScVal, scValToNative, xdr } from "@stellar/stellar-sdk";
import type { Circle, CircleStatus, Member, MemberStatus, PayoutQuote, RoundRecord } from "./types.js";

type Native = Record<string, unknown>;

const big = (v: unknown): bigint => (typeof v === "bigint" ? v : BigInt(v as number));
const num = (v: unknown): number => Number(v);
const variant = <T extends string>(v: unknown): T =>
  (Array.isArray(v) ? v[0] : v) as T;
const bytes = (v: unknown): Uint8Array => new Uint8Array(v as ArrayLike<number>);
const nums = (v: unknown): number[] => ((v as unknown[]) ?? []).map(num);

export function decodeMember(n: Native): Member {
  return {
    address: String(n.address),
    order: num(n.order),
    status: variant<MemberStatus>(n.status),
    collateral: big(n.collateral),
    paidThisRound: Boolean(n.paid_this_round),
    totalPaid: big(n.total_paid),
    totalReceived: big(n.total_received),
    receivedRound: num(n.received_round),
    claimable: big(n.claimable),
  };
}

export function decodeCircle(v: xdr.ScVal): Circle {
  const n = scValToNative(v) as Native;
  return {
    id: big(n.id),
    organizer: String(n.organizer),
    token: String(n.token),
    contribution: big(n.contribution),
    roundSecs: big(n.round_secs),
    size: num(n.size),
    status: variant<CircleStatus>(n.status),
    inviteHash: bytes(n.invite_hash),
    members: (n.members as Native[]).map(decodeMember),
    round: num(n.round),
    roundDeadline: big(n.round_deadline),
  };
}

export function decodeRound(n: Native): RoundRecord {
  return {
    round: num(n.round),
    settledAt: big(n.settled_at),
    paid: nums(n.paid),
    covered: nums(n.covered),
    removed: nums(n.removed),
    recipient: n.recipient === undefined || n.recipient === null ? null : num(n.recipient),
    pot: big(n.pot),
    heldBack: big(n.held_back),
    payout: big(n.payout),
    delivered: Boolean(n.delivered),
  };
}

export function decodeHistory(v: xdr.ScVal): RoundRecord[] {
  return (scValToNative(v) as Native[]).map(decodeRound);
}

export function decodeQuote(v: xdr.ScVal): PayoutQuote {
  const n = scValToNative(v) as Native;
  return {
    round: num(n.round),
    pot: big(n.pot),
    heldBack: big(n.held_back),
    payout: big(n.payout),
    stillOwed: big(n.still_owed),
  };
}

export const u64 = (v: bigint | number) => nativeToScVal(BigInt(v), { type: "u64" });
export const u32 = (v: number) => nativeToScVal(v, { type: "u32" });
export const i128 = (v: bigint) => nativeToScVal(v, { type: "i128" });
export const addr = (a: string) => new Address(a).toScVal();
export const bytesVal = (b: Uint8Array) => xdr.ScVal.scvBytes(b);
export const sym = (s: string) => xdr.ScVal.scvSymbol(s);

/** Storage keys, matching `DataKey` in contracts/circle/src/types.rs. */
export const keys = {
  nextId: () => xdr.ScVal.scvVec([sym("NextId")]),
  circle: (id: bigint) => xdr.ScVal.scvVec([sym("Circle"), u64(id)]),
  history: (id: bigint) => xdr.ScVal.scvVec([sym("History"), u64(id)]),
  memberCircles: (a: string) => xdr.ScVal.scvVec([sym("MemberCircles"), addr(a)]),
};
