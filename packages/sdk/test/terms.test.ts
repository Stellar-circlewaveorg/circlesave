import { describe, expect, it } from "vitest";
import { toHex } from "../src/bytes.js";
import { termsHash } from "../src/terms.js";

// Same vector as `terms_hash_test_vector` in contracts/circle/src/test/forming.rs.
const VECTOR = "b4a05eaa55dab2e64e800e247b9e673bff112bc10a7fa2da4d959a47b61087e8";

describe("termsHash", () => {
  it("matches the contract's encoding", () => {
    const h = termsHash({
      circleId: 7n,
      token: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
      contribution: 100_000_000n,
      roundSecs: 604_800n,
      size: 3,
      order: [
        "GDDOA7B6KNRVFIU25JHINASNN2FHVFEV3LWFBAUOGLTNHA6ZXX5SPY4W",
        "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
      ],
    });
    expect(toHex(h)).toBe(VECTOR);
  });

  it("changes when the order changes", () => {
    const base = {
      circleId: 7n,
      token: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
      contribution: 100_000_000n,
      roundSecs: 604_800n,
      size: 2,
      order: [
        "GDDOA7B6KNRVFIU25JHINASNN2FHVFEV3LWFBAUOGLTNHA6ZXX5SPY4W",
        "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
      ],
    };
    const swapped = { ...base, order: [...base.order].reverse() };
    expect(toHex(termsHash(base))).not.toBe(toHex(termsHash(swapped)));
  });
});
