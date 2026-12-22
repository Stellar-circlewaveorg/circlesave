// Read-only checks against the current testnet deployment.
import { quotePayout, termsHash, termsOf, toHex } from "@circlesave/sdk";
import { client, loadDeployment, log, server } from "./lib.js";

async function main() {
  const d = loadDeployment();
  const c = client(d.contractId);
  const health = await server.getHealth();
  if (health.status !== "healthy") throw new Error(`RPC not healthy: ${health.status}`);
  const count = await c.circleCount();
  log(`contract ${d.contractId}: ${count} circles`);
  if (count < 1n) throw new Error("expected at least the demo circle");
  if (d.demo?.circleId) {
    const id = BigInt(d.demo.circleId);
    const circle = await c.getCircle(id);
    if (!circle) throw new Error("demo circle not readable");
    const history = await c.getHistory(id);
    log(`demo circle ${id}: ${circle.status}, round ${circle.round}, ${history.length} settled rounds`);
    // The app computes terms and quotes locally; they must match the contract.
    const local = toHex(termsHash(termsOf(circle)));
    const onChain = toHex(await c.termsHashOnChain(id));
    if (local !== onChain) throw new Error(`terms hash mismatch: ${local} vs ${onChain}`);
    for (const m of circle.members) {
      const a = quotePayout(circle, m.address);
      const b = await c.quotePayoutOnChain(id, m.address);
      if (JSON.stringify(a, (_, v) => (typeof v === "bigint" ? v.toString() : v)) !==
          JSON.stringify(b, (_, v) => (typeof v === "bigint" ? v.toString() : v))) {
        throw new Error(`quote mismatch for ${m.address}`);
      }
    }
    log("terms hash and quotes match the contract");
    const { events } = await c.getCircleEvents(id);
    log(`${events.length} events still kept by the RPC node`);
  }
  log("smoke test passed");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
