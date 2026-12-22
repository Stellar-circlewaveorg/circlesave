import { describe, expect, it } from "vitest";
import { toHex } from "../src/bytes.js";
import { decodeSecret, encodeSecret, inviteHash, inviteLink, newInviteSecret, secretFromFragment } from "../src/invite.js";

describe("invites", () => {
  it("puts the secret in the fragment, never the path or query", () => {
    const secret = newInviteSecret();
    const link = inviteLink("https://example.org/", 12n, secret);
    const url = new URL(link);
    expect(url.pathname).toBe("/join/12");
    expect(url.search).toBe("");
    expect(secretFromFragment(url.hash)).toEqual(secret);
  });
  it("encodes URL-safe and decodes back", () => {
    const s = new Uint8Array([251, 255, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    const enc = encodeSecret(s);
    expect(enc).not.toMatch(/[+/=]/);
    expect(decodeSecret(enc)).toEqual(s);
  });
  it("rejects malformed secrets", () => {
    expect(decodeSecret("short")).toBeNull();
    expect(decodeSecret("has spaces in it!")).toBeNull();
    expect(secretFromFragment("#x=abc")).toBeNull();
  });
  it("hashes with sha256 like the contract", () => {
    // sha256("correct horse battery staple"), the secret used in contract tests.
    const h = inviteHash(new TextEncoder().encode("correct horse battery staple"));
    expect(toHex(h)).toBe("c4bbcb1fbec99d65bf59d85c8cb62ee2db963f0fe106f483d9afa73bd4e39a8a");
  });
  it("makes different secrets each time", () => {
    expect(toHex(newInviteSecret())).not.toBe(toHex(newInviteSecret()));
  });
});
