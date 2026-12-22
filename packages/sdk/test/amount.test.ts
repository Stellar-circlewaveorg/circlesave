import { describe, expect, it } from "vitest";
import { formatAmount, parseAmount } from "../src/amount.js";

describe("amounts", () => {
  it("formats stroops without floating point", () => {
    expect(formatAmount(100_000_000n)).toBe("10.00");
    expect(formatAmount(1n)).toBe("0.0000001");
    expect(formatAmount(12_345_678_900_000n)).toBe("1,234,567.89");
    expect(formatAmount(-5_000_000n)).toBe("-0.50");
    expect(formatAmount(0n, 0)).toBe("0");
  });
  it("parses user input exactly", () => {
    expect(parseAmount("10")).toBe(100_000_000n);
    expect(parseAmount("10.5")).toBe(105_000_000n);
    expect(parseAmount(" 1,000.25 ")).toBe(10_002_500_000n);
    expect(parseAmount("0.0000001")).toBe(1n);
    // 0.1 + 0.2 style rounding cannot happen.
    expect(parseAmount("0.3")).toBe(3_000_000n);
  });
  it("rejects anything else", () => {
    for (const bad of ["", "abc", "1.00000001", "-1", "1e5", "1.2.3", ".5"]) {
      expect(parseAmount(bad)).toBeNull();
    }
  });
  it("round-trips", () => {
    for (const v of [1n, 99n, 10_000_000n, 123_456_789n]) {
      expect(parseAmount(formatAmount(v, 7))).toBe(v);
    }
  });
});
