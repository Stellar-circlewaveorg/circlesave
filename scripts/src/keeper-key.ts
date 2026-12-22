/**
 * Create the keeper's low-balance testnet account, funded by the deployer with a small amount of XLM
 * (not Friendbot's 10,000), so a leaked key is worth little even on testnet.
 *
 *   pnpm --filter @circlesave/scripts run keeper-key
 *
 * The secret is stored only in .secrets/testnet-keys.json under "keeper". Put it in the repository's
 * KEEPER_SECRET Actions secret without printing it:
 *
 *   node -e 'process.stdout.write(require("./.secrets/testnet-keys.json").keeper)' | gh secret set KEEPER_SECRET
 */
import { Operation } from "@stellar/stellar-sdk";
import { ensureFunded, loadKey, log, server, submit } from "./lib.js";

const STARTING_XLM = "50";

async function main() {
  const deployer = loadKey("deployer");
  const keeper = loadKey("keeper");
  await ensureFunded(deployer);
  try {
    await server.getAccount(keeper.publicKey());
    log(`keeper ${keeper.publicKey()} already exists`);
    return;
  } catch {
    // Not created yet.
  }
  const r = await submit(deployer, [Operation.createAccount({ destination: keeper.publicKey(), startingBalance: STARTING_XLM })]);
  log(`created keeper ${keeper.publicKey()} with ${STARTING_XLM} XLM in ${r.hash}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
