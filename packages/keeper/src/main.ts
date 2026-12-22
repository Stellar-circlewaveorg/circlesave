/**
 * Settle every CircleSave round that is past its deadline.
 *
 *   KEEPER_SECRET=S... pnpm --filter @circlesave/keeper start [--dry-run]
 *
 * KEEPER_SECRET is a testnet key that pays the fees. Keep its balance low: it can only settle,
 * which anyone may do, and it never holds members' money.
 * CIRCLESAVE_CONTRACT_ID overrides the contract recorded in deployments/testnet.json.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { Asset, Keypair } from "@stellar/stellar-sdk";
import { CircleClient, formatAmount, keypairSigner, TESTNET } from "@circlesave/sdk";
import { runKeeper } from "./keeper.js";

// Optional local settings (see .env.example). Variables already set in the environment win.
const envFile = new URL("../../../.env", import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

const LOW_BALANCE_XLM = 5n * 10_000_000n;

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

  const result = await runKeeper(client, keypairSigner(kp), { dryRun, log: (l) => console.log(l) });
  console.log(
    `scanned ${result.scanned} circles: ${result.due} due, ${result.settled.length} settled, ${result.skipped.length} skipped, ${result.failed.length} failed`,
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
        ...result.failed.map((f) => `- circle ${f.id} failed: ${f.error}`),
        ``,
      ].join("\n"),
    );
  }
  if (result.failed.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
