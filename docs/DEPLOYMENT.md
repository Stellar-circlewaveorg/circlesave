# Deployment

CircleSave runs on the **Stellar testnet only** and is **unaudited**. Everything below uses test
money.

## What is deployed

`deployments/testnet.json` is the single record of the deployment. The app, keeper and scripts all
read it. It holds:

- `contractId` and `wasmHash`, and the `upload` and `deploy` transaction hashes;
- the testnet USDC token used by the app;
- the `demo` circle: members, and every transaction with its hash, ledger and time.

Every address and hash in the README comes from this file.

## Contract and demo circle

Requirements: Rust (installed from `rust-toolchain.toml` by rustup), Stellar CLI 30.1.0,
Node 22.12+, pnpm 10.

```bash
pnpm install
scripts/deploy-testnet.sh
```

This builds the contract with `stellar contract build`, deploys it with a deployer key funded by
Friendbot, and runs the four-member demo circle (Amara, Bayo, Chika, Dami; 10 USDC; one-hour
rounds):

- round 1: everyone pays; Amara collects with 30 USDC held back;
- round 2: Amara stops paying and is covered from what was held; Bayo collects;
- round 3: Amara is covered again and Dami, whose 4 USDC collateral is not enough, is removed;
  Chika collects and the circle ends a round early;
- then each member collects what is held for them.

It records every step in `deployments/testnet.json` and finishes with the smoke test, which checks
that the SDK's terms hash and payout quotes match the deployed contract.

The demo takes about three hours, because rounds keep their one-hour schedule. It is safe to stop:
`scripts/deploy-testnet.sh --resume` continues the current demo circle from chain state. Commit
`deployments/testnet.json` afterwards so the demo page shows the circle.

Keys are created on first use in `.secrets/testnet-keys.json` (git-ignored, owner-only
permissions). To use your own deployer key, set `CIRCLESAVE_DEPLOYER_SECRET` in `.env`.

### After a testnet reset

Testnet is reset from time to time, which deletes every contract and account. Run
`scripts/deploy-testnet.sh` again (the keys in `.secrets/` are reused; Friendbot funds them
again), delete `.secrets/e2e-state.json` if it exists, commit
the new `deployments/testnet.json`, recreate the keeper key (below), and redeploy the web app.

## Web app on Vercel

The app is static apart from the two dynamic routes and has no server-side secrets. It reads the
contract id from `deployments/testnet.json` at build time.

1. Import the repository in Vercel.
2. Set **Root Directory** to `apps/web`. Vercel detects Next.js and pnpm. Leave "Include files
   outside the root directory" on, since the app imports `deployments/testnet.json` and the SDK.
3. Keep the default build command; `pnpm build` in `apps/web` builds the SDK first.
4. Optional environment variables (see `apps/web/.env.example`): `NEXT_PUBLIC_REPO_URL` for the
   footer link, `NEXT_PUBLIC_CONTRACT_ID` to point at another deployment.

Every push to the main branch redeploys.

## Keeper (scheduled GitHub Action)

`.github/workflows/keeper.yml` runs `packages/keeper` every 15 minutes and settles every round past
its deadline. It needs one Actions secret, `KEEPER_SECRET`: a testnet key with a small balance.

```bash
pnpm --filter @circlesave/scripts run keeper-key
```

This creates an account funded with 50 XLM by the deployer and stores its secret in
`.secrets/testnet-keys.json`. Copy it to the repository secret without printing it:

```bash
node -e 'process.stdout.write(require("./.secrets/testnet-keys.json").keeper)' | gh secret set KEEPER_SECRET
```

Each settlement is capped at 25 XLM of network fees (`KEEPER_MAX_FEE_XLM`). On testnet, storage
rent can push a settlement above that (see [LIMITS.md](LIMITS.md#network-fees)); such rounds are
left for a later run and shown as warnings in the job summary, and anyone can still settle them
from the circle page. Top the key up from the deployer if fees stay high.

Run it by hand with `pnpm keeper` (uses `KEEPER_SECRET` from `.env`), or list due rounds without
sending anything with `pnpm --filter @circlesave/keeper start --dry-run`.

GitHub pauses scheduled workflows in repositories with no activity for 60 days; re-enable the
workflow from the Actions tab if that happens. The keeper is a convenience: anyone can settle a due
round from the circle page.

## Live testnet tests

`.github/workflows/testnet.yml` runs weekly and on demand: the smoke test, and the four-wallet
circle with one default (`scripts/src/e2e-testnet.ts`, about four hours). It needs no secrets; the
wallets are new each run and funded by Friendbot.

## Circles on the current deployment

For transparency, every circle created on the current contract so far, and why:

| Circle | Created by | Purpose |
|---|---|---|
| 1 | `scripts/src/demo.ts` | The demo circle shown on `/demo` |
| 2 | `scripts/src/e2e-testnet.ts` | A four-wallet run interrupted when the machine running it restarted; its wallet keys were only in memory, so it cannot finish as planned. The keeper settled its round 3 (transaction `3eec862d6166f48c4001df9d7801f0a3222e547596897b1d75b0ddf9ba618c2e`); later rounds were above the keeper's fee limit during the testnet rent spike and are left for later. The script now saves its keys so a run can resume. |
| 3 | `scripts/src/e2e-testnet.ts` | The four-wallet run with one default. Passed on 22 December 2026 after resuming from an interruption: rounds 3 and 4 covered from what was held back from wallet 2's pot, all checks passed, nothing left in the contract (round 4 settled in `688436450552d9c2d122627fd4774f8e71f881b340349f7ae4c6cee4898e6f85`) |
| 4 | `scripts/src/seed.ts` | A forming circle for trying the join flow |

## GitHub repository settings

- **About:** Rotating savings circles (ajo, esusu, susu, tanda) in USDC on Stellar, where a member
  who collects early cannot leave the others unpaid. Testnet, unaudited.
- **Website:** the Vercel URL of the web app.
- **Topics:** `stellar`, `soroban`, `savings`, `rosca`, `ajo`, `esusu`, `susu`, `tanda`, `usdc`,
  `nextjs`, `rust`, `financial-inclusion`.
- **Security:** enable private vulnerability reporting (Settings, Code security), which
  SECURITY.md relies on.
- **Actions secret:** `KEEPER_SECRET` (see above).
