import { hash } from "@stellar/stellar-sdk";
import { fromBase64Url, toBase64Url } from "./bytes.js";

/** 16 random bytes, enough that the secret cannot be guessed. */
export function newInviteSecret(): Uint8Array {
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  return b;
}

export function inviteHash(secret: Uint8Array): Uint8Array {
  return new Uint8Array(hash(secret));
}

/** URL-safe base64 without padding, for the link fragment. */
export function encodeSecret(secret: Uint8Array): string {
  return toBase64Url(secret);
}

export function decodeSecret(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(s)) return null;
  return fromBase64Url(s);
}

/**
 * The invite link. The secret is in the fragment (after #), which browsers
 * never send to a server. It becomes public on-chain once someone joins.
 */
export function inviteLink(origin: string, circleId: bigint, secret: Uint8Array): string {
  return `${origin.replace(/\/$/, "")}/join/${circleId}#s=${encodeSecret(secret)}`;
}

export function secretFromFragment(fragment: string): Uint8Array | null {
  const m = /(?:^#?|&)s=([A-Za-z0-9_-]+)/.exec(fragment);
  return m ? decodeSecret(m[1]) : null;
}
