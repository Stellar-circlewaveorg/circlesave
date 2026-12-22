export const DECIMALS = 7;
const SCALE = 10n ** BigInt(DECIMALS);

/** Format stroops as a decimal string, trimming trailing zeros (keeps at least `minFraction`). */
export function formatAmount(value: bigint, minFraction = 2): string {
  const neg = value < 0n;
  const abs = neg ? -value : value;
  const whole = abs / SCALE;
  let frac = (abs % SCALE).toString().padStart(DECIMALS, "0");
  frac = frac.replace(/0+$/, "");
  if (frac.length < minFraction) frac = frac.padEnd(minFraction, "0");
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "-" : ""}${wholeStr}${frac ? "." + frac : ""}`;
}

/**
 * Parse a user-entered decimal amount into stroops. Accepts "10", "10.5",
 * "1,000.25". Returns null for anything else, including more than 7 decimals.
 */
export function parseAmount(input: string): bigint | null {
  const s = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  if (frac.length > DECIMALS) return null;
  return BigInt(whole) * SCALE + BigInt(frac.padEnd(DECIMALS, "0"));
}
