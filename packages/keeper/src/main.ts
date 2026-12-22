/**
 * Settle every CircleSave round that is past its deadline.
 *
 *   KEEPER_SECRET=S... pnpm --filter @circlesave/keeper start [--dry-run]
 *
 * KEEPER_SECRET is a testnet key that pays the fees. Keep its balance low: it can only settle,
 * which anyone may do, and it never holds members' money.
 * KEEPER_MAX_FEE_XLM caps the network fee per settlement (default 25 XLM); rounds that would cost
 * more are left for a later run, and reported as a warning.
 * CIRCLESAVE_CONTRACT_ID overrides the contract recorded in deployments/testnet.json.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Asset, Keypair } from "@stellar/stellar-sdk";
import { CircleClient, formatAmount, keypairSigner, parseAmount, TESTNET } from "@circlesave/sdk";
import { runKeeper } from "./keeper.js";

// Optional local settings (see .env.example). Variables already set in the environment win.
const envFile = new URL("../../../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const LOW_BALANCE_XLM = 5n * 10_000_000n;
/** Default fee limit per settlement; override with KEEPER_MAX_FEE_XLM. */
const DEFAULT_MAX_FEE_XLM = "25";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const secret = process.env.KEEPER_SECRET;
  if (!secret && !dryRun) throw new Error("KEEPER_SECRET is not set (use --dry-run to only list due rounds)");

  const deployment = JSON.parse(readFileSync(new URL("../../../deployments/testnet.json", import.meta.url), "utf8")) as {
    contractId: string;
  };
  const contractId = process.env.CIRCLESAVE_CONTRACT_ID || deployment.contractId;
  const client = new CircleClient({ network: TESTNET, contractId });
  const kp = secret ? Keypair.fromSecret(secret) : Keypair.random();

  console.log(`contract ${contractId}`);
  if (secret) {
    const xlm = await client.balance(kp.publicKey(), Asset.native());
    console.log(`keeper ${kp.publicKey()} has ${formatAmount(xlm, 2)} XLM`);
    if (xlm < LOW_BALANCE_XLM) console.log(`::warning::keeper balance is below ${formatAmount(LOW_BALANCE_XLM, 0)} XLM; top it up with Friendbot`);
  }

  const maxFeeXlm = process.env.KEEPER_MAX_FEE_XLM || DEFAULT_MAX_FEE_XLM;
  const maxFee = parseAmount(maxFeeXlm);
  if (maxFee === null || maxFee <= 0n) throw new Error(`KEEPER_MAX_FEE_XLM is not a positive amount: ${maxFeeXlm}`);
  console.log(`fee limit per settlement: ${formatAmount(maxFee, 2)} XLM`);

  const result = await runKeeper(client, keypairSigner(kp), { dryRun, maxFee, log: (l) => console.log(l) });
  console.log(
    `scanned ${result.scanned} circles: ${result.due} due, ${result.settled.length} settled, ${result.skipped.length} skipped, ${result.deferred.length} left for later (fee too high), ${result.failed.length} failed`,
  );

  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const rows = result.settled.map((s) => `| ${s.id} | ${s.round} | [${s.hash.slice(0, 12)}…](https://stellar.expert/explorer/testnet/tx/${s.hash}) |`);
    appendFileSync(
      summary,
      [
        `### Keeper run`,
        ``,
        `Scanned ${result.scanned} circles; ${result.due} due; ${result.settled.length} settled; ${result.failed.length} failed.`,
        ``,
        ...(rows.length ? [`| Circle | Round | Transaction |`, `|---|---|---|`, ...rows, ``] : []),
        ...result.deferred.map((f) => `- circle ${f.id} left for later: network fee ${formatAmount(f.fee, 2)} XLM is above the limit`),
        ...result.failed.map((f) => `- circle ${f.id} failed: ${f.error}`),
        ``,
      ].join("\n"),
    );
  }
  for (const f of result.deferred) {
    console.log(`::warning::circle ${f.id} was not settled: network fee ${formatAmount(f.fee, 2)} XLM is above the ${formatAmount(maxFee, 2)} XLM limit`);
  }
  if (result.failed.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
