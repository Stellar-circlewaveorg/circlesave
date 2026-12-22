import type { Circle } from "@circlesave/sdk";
import { DEPLOYMENT } from "./config";
import { shortAddress } from "./format";

/** Display names: the demo circle's members have names; everyone else a short address. */
export function nameMap(circle: Circle): Map<string, string> {
  const demo = DEPLOYMENT.demo;
  const m = new Map<string, string>();
  for (const x of circle.members) m.set(x.address, shortAddress(x.address));
  if (demo && demo.circleId === circle.id.toString()) {
    for (const d of demo.members) m.set(d.address, d.name);
  }
  return m;
}
