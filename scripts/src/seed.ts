// Create a real circle on testnet for trying the app with your own wallet.
//
//   pnpm --filter @circlesave/scripts run seed [--origin http://localhost:3000] [--size 3]
//
// A seed wallet (funded by Friendbot, key kept in .secrets/) organises a circle of 1 USDC with
// one-hour rounds and joins first. The script prints the invite link: open it, connect a testnet
// wallet that holds a little USDC, and join. The circle starts once it is full and everyone agrees.
import { formatAmount, inviteHash, inviteLink, newInviteSecret } from "@circlesave/sdk";
import { client, ensureFunded, ensureUsdc, loadDeployment, loadKey, log, signerOf } from "./lib.js";

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function main() {
  const origin = arg("origin", "http://localhost:3000").replace(/\/$/, "");
  const size = Number(arg("size", "3"));
  if (!Number.isInteger(size) || size < 2 || size > 20) throw new Error("--size must be 2 to 20");
  const contribution = 10_000_000n; // 1 USDC

  const d = loadDeployment();
  const c = client(d.contractId);
  const organiser = loadKey("seed-organiser");
  await ensureFunded(organiser);
  await ensureUsdc(organiser, String(size));

  const secret = newInviteSecret();
  const r = await c.create(signerOf(organiser), {
    token: d.token.contract,
    contribution,
    roundSecs: 3600n,
    size,
    inviteHash: inviteHash(secret),
  });
  const id = r.returnValue;
  log(`created circle ${id} (${size} people, ${formatAmount(contribution)} USDC every hour) in ${r.hash}`);
  log(`organiser: ${organiser.publicKey()}`);
  console.log(`\nInvite link (the secret after # never leaves the browser):\n${inviteLink(origin, id, secret)}\n`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
