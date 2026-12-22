import { rpc, scValToNative, xdr } from "@stellar/stellar-sdk";
import { u64 } from "./codec.js";

export const EVENT_NAMES = [
  "created",
  "joined",
  "left",
  "order_set",
  "confirmed",
  "started",
  "contributed",
  "covered",
  "removed",
  "paid_out",
  "held_back",
  "collateral_added",
  "refunded",
  "claimed",
  "completed",
  "cancelled",
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export interface CircleEvent {
  name: EventName;
  circleId: bigint;
  /** Event fields, with i128/u64 as bigint and addresses as strings. */
  data: Record<string, unknown>;
  ledger: number;
  /** ISO time the ledger closed. */
  at: string;
  txHash: string;
  id: string;
}

export function decodeEvent(e: rpc.Api.EventResponse): CircleEvent | null {
  if (e.topic.length < 2) return null;
  const name = scValToNative(e.topic[0]) as string;
  if (!(EVENT_NAMES as readonly string[]).includes(name)) return null;
  const circleId = BigInt(scValToNative(e.topic[1]) as bigint);
  const raw = scValToNative(e.value) as Record<string, unknown> | undefined;
  return {
    name: name as EventName,
    circleId,
    data: raw ?? {},
    ledger: e.ledger,
    at: e.ledgerClosedAt,
    txHash: e.txHash,
    id: e.id,
  };
}

/** Topic filter for one circle: any event name, this circle id. */
export function circleTopicFilter(circleId: bigint): string[][] {
  return [["*", u64(circleId).toXDR("base64")]];
}

export function eventTopicFilter(name: EventName): string[][] {
  return [[xdr.ScVal.scvSymbol(name).toXDR("base64"), "*"]];
}
