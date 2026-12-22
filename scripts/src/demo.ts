// Runs the demo circle on testnet: four members, one-hour rounds.
//
// Round 1: everyone pays; Amara (first in line, no collateral) receives with
//          most of the pot held back.
// Round 2: Amara stops paying. After the deadline the payment is covered
//          from what was held back; Bayo receives.
// Round 3: Amara still does not pay (covered again) and Dami, who has not
//          received yet, also stops paying. Dami's 4 USDC collateral is not
//          enough, so Dami is removed and the circle ends a round early;
//          Chika receives.
// Then everyone collects what is held for them.
//
// Each step reads the chain first, so the script can be stopped and run
// again at any time. Every transaction is recorded in deployments/testnet.json.
import { formatAmount, inviteHash, type TxResult } from "@circlesave/sdk";
import { client, ensureFunded, ensureUsdc, loadDeployment, loadKey, log, saveDeployment, signerOf, sleep } from "./lib.js";

const NAMES = ["Amara", "Bayo", "Chika", "Dami"];
const CONTRIBUTION = 100_000_000n; // 10 USDC
const ROUND_SECS = 3600n;
const COLLATERAL = [0n, 0n, 0n, 40_000_000n]; // Dami puts down 4 USDC
const SKIPS: Record<number, number[]> = { 2: [0], 3: [0, 3] };

async function main() {
  const d = loadDeployment();
  const c = client(d.contractId);
  const keys = NAMES.map((n) => loadKey(`demo-${n.toLowerCase()}`));
  const keeper = loadKey("deployer");
  const name = (addr: string) => NAMES[keys.findIndex((k) => k.publicKey() === addr)] ?? "someone";

  d.demo ??= {
    circleId: "",
    contribution: CONTRIBUTION.toString(),
    roundSecs: Number(ROUND_SECS),
    members: NAMES.map((n, i) => ({ name: n, address: keys[i].publicKey(), collateral: COLLATERAL[i].toString() })),
    steps: [],
  };
  const demo = d.demo;
  const record = (kind: string, actor: string, label: string, r: TxResult<unknown>, round?: number) => {
    demo.steps.push({ kind, actor, round, label, hash: r.hash, ledger: r.ledger, at: new Date().toISOString() });
    saveDeployment(d);
    log(`${label} — ${r.hash}`);
  };

  for (const [i, kp] of keys.entries()) {
    await ensureFunded(kp);
    await ensureUsdc(kp, "50");
    log(`${NAMES[i]} ready: ${kp.publicKey()}`);
  }
  await ensureFunded(keeper);

  // The invite secret is kept locally so the script can resume.
  const secretKp = loadKey("demo-invite");
  const secret = secretKp.rawSecretKey().slice(0, 16);

  if (!demo.circleId) {
    const r = await c.create(signerOf(keys[0]), {
      token: d.token.contract,
      contribution: CONTRIBUTION,
      roundSecs: ROUND_SECS,
      size: 4,
      inviteHash: inviteHash(secret),
    });
    demo.circleId = r.returnValue.toString();
    record("create", "Amara", `Amara created circle ${demo.circleId}: 4 people, 10 USDC each hour`, r);
  }
  const id = BigInt(demo.circleId);

  for (;;) {
    const circle = await c.getCircle(id);
    if (!circle) throw new Error("demo circle not found");
    if (circle.status === "Forming") {
      const next = keys.findIndex((k, i) => i > 0 && !circle.members.some((m) => m.address === k.publicKey()));
      if (next > 0) {
        const r = await c.join(signerOf(keys[next]), id, secret, COLLATERAL[next]);
        const extra = COLLATERAL[next] > 0n ? ` with ${formatAmount(COLLATERAL[next])} USDC collateral` : "";
        record("join", NAMES[next], `${NAMES[next]} joined${extra}`, r);
        continue;
      }
      const unconfirmed = circle.members.find((m) => m.status === "Joined");
      if (unconfirmed) {
        const kp = keys.find((k) => k.publicKey() === unconfirmed.address)!;
        const r = await c.confirm(signerOf(kp), circle);
        record("confirm", name(kp.publicKey()), `${name(kp.publicKey())} agreed to the order, amount and dates`, r);
        continue;
      }
      const r = await c.start(signerOf(keeper), id);
      record("start", "keeper", "The circle started", r, 1);
      continue;
    }
    if (circle.status === "Active") {
      const round = circle.round;
      const skip = SKIPS[round] ?? [];
      const payer = circle.members.findIndex(
        (m, i) => m.status === "Active" && !m.paidThisRound && !skip.includes(i),
      );
      if (payer >= 0) {
        const kp = keys[payer];
        const r = await c.contribute(signerOf(kp), id);
        record("contribute", NAMES[payer], `Round ${round}: ${NAMES[payer]} paid 10 USDC`, r, round);
        continue;
      }
      const wait = Number(circle.roundDeadline) * 1000 - Date.now() + 15_000;
      if (wait > 0) {
        log(`round ${round}: waiting ${Math.ceil(wait / 60000)} min for the deadline (${skip.map((i) => NAMES[i]).join(", ")} did not pay)`);
        await sleep(Math.min(wait, 5 * 60_000));
        continue;
      }
      const r = await c.settle(signerOf(keeper), id);
      record("settle", "keeper", `Round ${round} settled after the deadline`, r, round);
      continue;
    }
    if (circle.status === "Completed") {
      const owed = circle.members.find((m) => m.claimable > 0n);
      if (owed) {
        const kp = keys.find((k) => k.publicKey() === owed.address)!;
        const r = await c.claim(signerOf(kp), id);
        record("claim", name(owed.address), `${name(owed.address)} collected ${formatAmount(r.returnValue)} USDC held for them`, r);
        continue;
      }
      demo.completedAt ??= new Date().toISOString();
      saveDeployment(d);
      log(`demo circle ${id} completed`);
      return;
    }
    throw new Error(`unexpected status ${circle.status}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
