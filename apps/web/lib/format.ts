import { formatAmount } from "@circlesave/sdk";

export const usdc = (v: bigint) => formatAmount(v, 2);

/** GABC…WXYZ */
export const shortAddress = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

/** "2 d 3 h", "45 min", "30 s": short, language-neutral units. */
export function duration(secs: number): string {
  if (secs <= 0) return "0 s";
  const d = Math.floor(secs / 86_400);
  const h = Math.floor((secs % 86_400) / 3_600);
  const m = Math.floor((secs % 3_600) / 60);
  if (d > 0) return h > 0 ? `${d} d ${h} h` : `${d} d`;
  if (h > 0) return m > 0 ? `${h} h ${m} min` : `${h} h`;
  if (m > 0) return `${m} min`;
  return `${secs} s`;
}
