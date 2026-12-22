// End-to-end test on the live testnet: four fresh wallets run a full circle and one defaults.
//
//   pnpm --filter @circlesave/scripts run e2e:testnet
//
// Wallet 2 collects the pot in round 2 and then stops paying. Rounds 3 and 4 wait for the
// deadline, are settled by a fifth wallet, and wallet 2's missed payments are covered from the
// money held back from its pot. The test then checks, from chain state and USDC balances, that
// every member who paid every round got back at least what they paid in, and that the contract
// holds nothing for the circle once everyone has collected.
//
// Rounds are one hour (the contract's minimum) and keep their schedule, so a run takes about
// four hours. Wallets are new for each run and funded by Friendbot. Their keys and the run's
// progress are kept in .secrets/ (never committed) so an interrupted run resumes where it stopped.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { formatAmount, inviteHash, newInviteSecret, type Circle } from "@circlesave/sdk";
import { client, ensureFunded, ensureUsdc, loadDeployment, loadKey, log, ROOT, signerOf, sleep, USDC } from "./lib.js";

const STATE_FILE = join(ROOT, ".secrets", "e2e-state.json");

interface State {
  run: string;
  circleId?: string;
  before?: string[];
}

const SIZE = 4;
const CONTRIBUTION = 10_000_000n; // 1 USDC
const ROUND_SECS = 3600n;
const DEFAULTER = 1;
const DEFAULT_FROM_ROUND = 3;

function check(cond: boolean, msg: string) {
  if (!cond) throw new Error(`FAILED: ${msg}`);
  log(`ok: ${msg}`);
}

async function main() {
  const d = loadDeployment();
  const c = client(d.contractId);
  const state: State = existsSync(STATE_FILE) ? JSON.parse(readFileSync(STATE_FILE, "utf8")) : { run: Date.now().toString(36) };
  mkdirSync(join(ROOT, ".secrets"), { recursive: true });
  const save = () => writeFileSync(STATE_FILE, JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  save();
  log(`run ${state.run}${state.circleId ? `, resuming circle ${state.circleId}` : ""}`);
  const wallets = Array.from({ length: SIZE }, (_, i) => loadKey(`e2e-${state.run}-w${i + 1}`));
  const settler = loadKey(`e2e-${state.run}-settler`);

  let before: bigint[];
  if (!state.before) {
    for (const [i, kp] of wallets.entries()) {
      await ensureFunded(kp);
      await ensureUsdc(kp, "6");
      log(`wallet ${i + 1}: ${kp.publicKey()}`);
    }
    await ensureFunded(settler);
    before = await Promise.all(wallets.map((k) => c.balance(k.publicKey(), USDC)));
    state.before = before.map(String);
    save();
  } else {
    before = state.before.map(BigInt);
  }

  const secret = newInviteSecret();
  if (!state.circleId) {
    const created = await c.create(signerOf(wallets[0]), {
      token: d.token.contract,
      contribution: CONTRIBUTION,
      roundSecs: ROUND_SECS,
      size: SIZE,
      inviteHash: inviteHash(secret),
    });
    state.circleId = created.returnValue.toString();
    save();
    log(`created circle ${state.circleId} in ${created.hash}`);
    for (const kp of wallets.slice(1)) await c.join(signerOf(kp), created.returnValue, secret, 0n);
  }
  const id = BigInt(state.circleId);

  let circle = (await c.getCircle(id)) as Circle;
  if (circle.members.length < SIZE) throw new Error(`circle ${id} was interrupted while members were joining; delete ${STATE_FILE} to start a new run`);
  if (circle.status === "Forming") {
    for (const [i, kp] of wallets.entries()) if (circle.members[i].status === "Joined") await c.confirm(signerOf(kp), circle);
    await c.start(signerOf(settler), id);
    log("started");
  }

  for (;;) {
    circle = (await c.getCircle(id)) as Circle;
    if (circle.status !== "Active") break;
    const round = circle.round;
    const payer = circle.members.findIndex(
      (m, i) => m.status === "Active" && !m.paidThisRound && !(i === DEFAULTER && round >= DEFAULT_FROM_ROUND),
    );
    if (payer >= 0) {
      const r = await c.contribute(signerOf(wallets[payer]), id);
      log(`round ${round}: wallet ${payer + 1} paid (${r.hash})`);
      continue;
    }
    const wait = Number(circle.roundDeadline) * 1000 - Date.now() + 15_000;
    if (wait > 0) {
      log(`round ${round}: wallet ${DEFAULTER + 1} did not pay; ${Math.ceil(wait / 60_000)} min to the deadline`);
      await sleep(Math.min(wait, 5 * 60_000));
      continue;
    }
    const r = await c.settle(signerOf(settler), id);
    log(`round ${round}: settled after the deadline (${r.hash})`);
  }

  check(circle.status === "Completed", "the circle completed");
  const history = await c.getHistory(id);
  check(history.length === SIZE, `${SIZE} rounds were recorded on-chain`);
  for (const r of history) {
    check(r.recipient === r.round - 1, `round ${r.round} paid wallet ${r.round}`);
    if (r.round >= DEFAULT_FROM_ROUND) check(r.covered.includes(DEFAULTER), `round ${r.round}: the missed payment was covered`);
  }
  check(circle.members[DEFAULTER].status !== "Removed", "the defaulter's missed payments were fully covered, so it was not removed");

  for (const [i, m] of circle.members.entries()) {
    if (m.claimable > 0n) {
      const r = await c.claim(signerOf(wallets[i]), id);
      log(`wallet ${i + 1} collected ${formatAmount(r.returnValue)} USDC`);
    }
  }
  circle = (await c.getCircle(id)) as Circle;
  check(
    circle.members.every((m) => m.claimable === 0n && m.collateral === 0n),
    "nothing is left in the contract for this circle",
  );

  const after = await Promise.all(wallets.map((k) => c.balance(k.publicKey(), USDC)));
  for (const [i, m] of circle.members.entries()) {
    const delta = after[i] - before[i];
    log(`wallet ${i + 1}: paid ${formatAmount(m.totalPaid)}, received ${formatAmount(m.totalReceived)}, balance change ${formatAmount(delta)} USDC`);
    if (i !== DEFAULTER) {
      check(m.totalPaid === CONTRIBUTION * BigInt(SIZE), `wallet ${i + 1} paid every round`);
      check(delta >= 0n, `wallet ${i + 1} got back at least what it paid in`);
    }
  }
  rmSync(STATE_FILE);
  log(`end-to-end test passed on circle ${id}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
