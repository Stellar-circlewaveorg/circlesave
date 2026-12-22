/** Parse a circle id from a URL segment; null if it is not a positive integer. */
export function parseId(raw: string | undefined): bigint | null {
  if (!raw || !/^[1-9]\d{0,18}$/.test(raw)) return null;
  return BigInt(raw);
}
