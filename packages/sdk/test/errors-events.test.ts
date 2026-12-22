import { describe, expect, it } from "vitest";
import { nativeToScVal, scValToNative, xdr, type rpc } from "@stellar/stellar-sdk";
import { CircleError, ERROR_MESSAGES, ERROR_NAMES, parseContractError } from "../src/errors.js";
import { circleTopicFilter, decodeEvent } from "../src/events.js";
import { decodeCircle } from "../src/codec.js";

describe("errors", () => {
  it("parses contract error codes from host messages", () => {
    const e = parseContractError("HostError: Error(Contract, #8) ... escalating error to panic");
    expect(e).toBeInstanceOf(CircleError);
    expect(e?.errorName).toBe("WrongSecret");
    expect(parseContractError("Error(Budget, ExceededLimit)")).toBeNull();
  });
  it("has a message for every code", () => {
    for (const name of Object.values(ERROR_NAMES)) expect(ERROR_MESSAGES[name]).toBeTruthy();
    expect(Object.keys(ERROR_NAMES)).toHaveLength(22);
  });
});

describe("events", () => {
  it("decodes a paid_out event", () => {
    const e = {
      topic: [xdr.ScVal.scvSymbol("paid_out"), nativeToScVal(3n, { type: "u64" })],
      value: nativeToScVal(
        { amount: 100n, delivered: true, member: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", round: 2 },
        { type: { amount: ["symbol", "i128"], delivered: ["symbol", "bool"], member: ["symbol", "address"], round: ["symbol", "u32"] } },
      ),
      ledger: 10,
      ledgerClosedAt: "2026-12-22T00:00:00Z",
      txHash: "ab",
      id: "1",
    } as unknown as rpc.Api.EventResponse;
    const d = decodeEvent(e);
    expect(d?.name).toBe("paid_out");
    expect(d?.circleId).toBe(3n);
    expect(d?.data.amount).toBe(100n);
    expect(d?.data.delivered).toBe(true);
  });
  it("ignores unknown events", () => {
    const e = { topic: [xdr.ScVal.scvSymbol("transfer"), nativeToScVal(1n, { type: "u64" })], value: xdr.ScVal.scvVoid() };
    expect(decodeEvent(e as unknown as rpc.Api.EventResponse)).toBeNull();
  });
  it("filters by circle id in the second topic", () => {
    const f = circleTopicFilter(5n);
    expect(f[0][0]).toBe("*");
    expect(scValToNative(xdr.ScVal.fromXDR(f[0][1], "base64"))).toBe(5n);
  });
});

describe("codec", () => {
  it("decodes a circle struct", () => {
    const G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
    const member = nativeToScVal(
      {
        address: G, claimable: 0n, collateral: 5n, order: 0, paid_this_round: true, received_round: 0,
        status: ["Active"], total_paid: 10n, total_received: 0n,
      },
      {
        type: {
          address: ["symbol", "address"], claimable: ["symbol", "i128"], collateral: ["symbol", "i128"],
          order: ["symbol", "u32"], paid_this_round: ["symbol", "bool"], received_round: ["symbol", "u32"],
          status: ["symbol", null], total_paid: ["symbol", "i128"], total_received: ["symbol", "i128"],
        },
      },
    );
    const entry = (k: string, v: xdr.ScVal) => new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(k), val: v });
    const v = xdr.ScVal.scvMap([
      entry("contribution", nativeToScVal(100n, { type: "i128" })),
      entry("id", nativeToScVal(9n, { type: "u64" })),
      entry("invite_hash", xdr.ScVal.scvBytes(new Uint8Array(32))),
      entry("members", xdr.ScVal.scvVec([member])),
      entry("organizer", nativeToScVal(G, { type: "address" })),
      entry("round", nativeToScVal(1, { type: "u32" })),
      entry("round_deadline", nativeToScVal(50n, { type: "u64" })),
      entry("round_secs", nativeToScVal(3600n, { type: "u64" })),
      entry("size", nativeToScVal(2, { type: "u32" })),
      entry("status", xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Active")])),
      entry("token", nativeToScVal(G, { type: "address" })),
    ]);
    const c = decodeCircle(v);
    expect(c.id).toBe(9n);
    expect(c.status).toBe("Active");
    expect(c.members[0]).toMatchObject({ address: G, collateral: 5n, paidThisRound: true, status: "Active" });
    expect(c.roundSecs).toBe(3600n);
  });
});

describe("cursorLedger", () => {
  it("reads the ledger from a paging cursor", async () => {
    const { cursorLedger } = await import("../src/client.js");
    expect(cursorLedger("0027397892733988864-0000000000")).toBe(6379069);
    expect(cursorLedger("garbage")).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("checkFee", () => {
  it("allows fees up to the cap and the per-transaction maximum", async () => {
    const { checkFee, FeeTooHighError, MAX_TX_FEE } = await import("../src/client.js");
    expect(() => checkFee(100n, 100n)).not.toThrow();
    expect(() => checkFee(MAX_TX_FEE)).not.toThrow();
    expect(() => checkFee(101n, 100n)).toThrow(FeeTooHighError);
    expect(() => checkFee(MAX_TX_FEE + 1n)).toThrow(FeeTooHighError);
    // A cap above the network maximum still cannot exceed it.
    expect(() => checkFee(MAX_TX_FEE + 1n, MAX_TX_FEE * 2n)).toThrow(FeeTooHighError);
  });
});
