import { hash, xdr } from "@stellar/stellar-sdk";
import { addr, i128, sym, u32, u64 } from "./codec.js";
import type { Circle, Terms } from "./types.js";

export function termsOf(circle: Circle): Terms {
  return {
    circleId: circle.id,
    token: circle.token,
    contribution: circle.contribution,
    roundSecs: circle.roundSecs,
    size: circle.size,
    order: circle.members.map((m) => m.address),
  };
}

/**
 * The value members agree to with `confirm`: sha256 of the XDR of the
 * `Terms` struct as an ScVal map. Map keys are sorted, as Soroban requires.
 */
export function termsScVal(t: Terms): xdr.ScVal {
  const entry = (k: string, v: xdr.ScVal) => new xdr.ScMapEntry({ key: sym(k), val: v });
  return xdr.ScVal.scvMap([
    entry("circle_id", u64(t.circleId)),
    entry("contribution", i128(t.contribution)),
    entry("order", xdr.ScVal.scvVec(t.order.map(addr))),
    entry("round_secs", u64(t.roundSecs)),
    entry("size", u32(t.size)),
    entry("token", addr(t.token)),
  ]);
}

export function termsHash(t: Terms): Uint8Array {
  return new Uint8Array(hash(termsScVal(t).toXDR()));
}

