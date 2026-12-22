import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import fr from "../messages/fr.json";

type Tree = { [k: string]: string | Tree };

function flatten(t: Tree, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(t)) {
    if (typeof v === "string") out[prefix + k] = v;
    else Object.assign(out, flatten(v, `${prefix}${k}.`));
  }
  return out;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const e = flatten(en as Tree);
  const f = flatten(fr as Tree);

  it("French has exactly the English keys", () => {
    expect(Object.keys(f).sort()).toEqual(Object.keys(e).sort());
  });

  it("every message uses the same placeholders in both languages", () => {
    for (const k of Object.keys(e)) expect(placeholders(f[k] ?? ""), k).toEqual(placeholders(e[k]));
  });

  it("no message is empty", () => {
    for (const [k, v] of Object.entries({ ...e, ...f })) expect(v.trim(), k).not.toBe("");
  });
});
