# CircleSave

**Rotating savings circles (ajo, esusu, susu, tanda) in USDC on Stellar, for groups who already save
together, where a member who collects early cannot leave the others unpaid.**

[![CI](https://github.com/Stellar-circlewaveorg/circlesave/actions/workflows/ci.yml/badge.svg)](https://github.com/Stellar-circlewaveorg/circlesave/actions/workflows/ci.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)

> **Testnet, unaudited.** CircleSave runs only on the Stellar test network with test money. It is
> not a bank or an investment product. Read the safety note on the app's `/legal` page and
> [SECURITY.md](SECURITY.md).

## Proof: it runs on testnet

| | |
|---|---|
| Live app | [circlesave-hazel.vercel.app](https://circlesave-hazel.vercel.app): [step-by-step demo](https://circlesave-hazel.vercel.app/demo), [circle 1 read from the chain](https://circlesave-hazel.vercel.app/circle/1) |
| Contract | [`CCEOHPKIYI3CEIH2DOZXRGKZF5SAHKU5YFKDVNQIAZU7PQDGAPYZEN4O`](https://stellar.expert/explorer/testnet/contract/CCEOHPKIYI3CEIH2DOZXRGKZF5SAHKU5YFKDVNQIAZU7PQDGAPYZEN4O) |
| Wasm hash | `3a01ed68f41db58e5aecdd70a0b8073b5ba23fab00061b48a2294581e0cd6b67` ([upload](https://stellar.expert/explorer/testnet/tx/75cc9a292bd542dfaae71c0e54d40fe2677a8cb2dea0d32c318d91efb8998dca), [deploy](https://stellar.expert/explorer/testnet/tx/f85a90531972105656563dee6b7e23a32609e1da1a0bc20f948acca2716af297)) |
| Token | Testnet USDC [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |
| Demo circle | Circle 1: four members, 10 USDC, one-hour rounds. One member stopped paying after collecting first; another was removed. Every step: [`deployments/testnet.json`](deployments/testnet.json) |
| One real transaction | [Amara creates circle 1](https://stellar.expert/explorer/testnet/tx/aab4b21f7cef728af5c0d7eb935b4a9ab5ddf89b96b92ee2ed34a6a0b29a4c6a) |

What happened in the demo circle, all on testnet (22 transactions, 22 December 2026):

| Member | Turn | What they did | Paid in | Got back | Result |
|---|---|---|---:|---:|---:|
| Amara | 1 | Collected first with 30 USDC held back, then stopped paying; both missed payments were covered from the held money | 30 | 40 | +10 |
| Bayo | 2 | Paid every round; 20 USDC held at their turn, returned at the end | 30 | 40 | +10 |
| Chika | 3 | Paid every round | 30 | 34 | +4 |
| Dami | 4 | Stopped paying before their turn; their 4 USDC collateral was not enough, so they were removed and their turn skipped | 24 (20 paid + 4 collateral) | 0 | −24 |

Nobody who kept paying lost anything, even though the first person to collect walked away.
The round 3 settlement: [`c8ab1e74…`](https://stellar.expert/explorer/testnet/tx/c8ab1e74616ac3d876305b08f04ee75866f433bc9bf4302640a47634a59b61b8).

Open [`/demo`](https://circlesave-hazel.vercel.app/demo) for a step-by-step replay, no wallet needed, or
[`/circle/1`](https://circlesave-hazel.vercel.app/circle/1) for the live state read from the chain. Both also work when you run
the app locally (below).

![The demo circle's page: members, held-back money and the timeline of what happened](docs/images/circle-desktop.png)

<img src="docs/images/demo-mobile.png" alt="The demo replay on a phone" width="300">

## The guarantee

> Before a pot is paid out, the contract checks that the recipient has enough collateral to cover
> every payment they still owe. If not, it holds back the missing part from the pot as their
> collateral.

So **a member who makes every payment always receives at least as much as they paid in.** The
early recipient gets the held-back part back at the end if they keep paying; if they stop, their
missed payments come out of it and nobody else is short.

This is checked after every call on **20,000 random circles** (143,874 rounds, 155,898 payments
covered from collateral, 20,019 removals), by named tests for every edge case, and on testnet.
The argument, the test and the limits are in [docs/GUARANTEE.md](docs/GUARANTEE.md).

## How it differs from existing projects

[Ajosave](https://github.com/Faithy54/ajosave) (by JosephOnuh; read from this public fork) already
brings ajo circles to Stellar, with a Next.js app, a Paystack fiat on-ramp server, reputation
scores, and a contract per circle that has an admin, upgrade and pause. It inspired this work. When
a member misses a payment there, the contract emits a `member_defaulted` event, but the payout does
not hold anything back, so a member who collects early and stops paying still leaves the others
short.

CircleSave differs in four ways:

- **The held-back rule** above, enforced by the contract and proved by tests: the people later in
  line cannot be left unpaid.
- **No admin, no upgrade, no pause.** Nobody, including the organiser or the deployers, can move
  members' money.
- **No server.** The app reads the chain directly, so what you see is what the contract holds.
- **One contract for every circle**, with each settled round stored on-chain for a permanent,
  public timeline.

## Quick start

You need Node 22.12 or newer and pnpm 10 (`corepack enable`). Rust and the Stellar CLI are needed
only for the contract.

```bash
git clone https://github.com/Stellar-circlewaveorg/circlesave.git circlesave
cd circlesave
pnpm install
pnpm dev
```

Open http://localhost:3000. The app uses the deployed testnet contract from
`deployments/testnet.json`; `/demo` and `/circle/1` work without a wallet. To take part in a circle,
use a Stellar wallet such as Freighter set to **Testnet**, fund it with Friendbot, and get test USDC
from the [Circle faucet](https://faucet.circle.com/) (the app adds the USDC trustline for you).

To try joining a circle with your own wallet, create one that is waiting for members:

```bash
pnpm --filter @circlesave/scripts run seed
```

It prints an invite link for `http://localhost:3000`.

Contract tests, and a build that reproduces the deployed Wasm (its SHA-256 is the Wasm hash above,
`3a01ed68…6b67`):

```bash
cargo test
stellar contract build
sha256sum target/wasm32v1-none/release/circlesave_circle.wasm
```

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    W[Web app<br/>apps/web]
    K[Wallet]
  end
  subgraph "Stellar testnet"
    R[RPC node]
    C[CircleSave contract<br/>contracts/circle]
    U[USDC]
  end
  S[SDK<br/>packages/sdk]
  KP[Keeper<br/>packages/keeper]
  W --> S --> R --> C --> U
  W -- sign --> K
  KP --> S
```

| Path | What it is |
|---|---|
| `contracts/circle` | Soroban contract managing every circle |
| `packages/sdk` | Typed client, event decoding, terms hash, schedule and payout preview, invite links, calendar files |
| `packages/keeper` | Settles rounds past their deadline; runs every 15 minutes as a GitHub Action |
| `apps/web` | Mobile-first Next.js app, English and French (French marked as needing review) |
| `scripts` | Deploy, demo circle, seed, smoke test, live four-wallet test |

More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the reasons behind each choice in
[docs/DECISIONS.md](docs/DECISIONS.md).

## Contract reference

Amounts are `i128` with 7 decimals. Every function that changes state requires the listed signer.

| Function | Signed by | What it does |
|---|---|---|
| `create(organizer, token, contribution, round_secs, size, invite_hash) -> u64` | organiser | New circle; the organiser joins first. Size 2 to 20, round 1 hour to 92 days |
| `join(member, circle_id, invite_secret, collateral)` | member | Join with the invite secret; collateral is optional |
| `leave(member, circle_id)` | member | Only while forming; collateral returned |
| `set_order(circle_id, addresses)` | organiser | Only while forming; clears all confirmations |
| `confirm(member, circle_id, terms_hash)` | member | Agree to the exact order, amount and dates; only when full |
| `start(circle_id)` | anyone | When full and everyone confirmed; round 1 begins |
| `contribute(member, circle_id)` | member | Once per round, before the deadline; the last payment settles the round |
| `settle(circle_id)` | anyone | After the deadline (or when all have paid) |
| `add_collateral(member, circle_id, amount)` | member | While forming or running |
| `claim(member, circle_id) -> i128` | member | Collect held money after completion or cancellation, or a payout that could not be delivered |
| `cancel(circle_id)` | organiser | Only while forming; all collateral becomes collectable |
| `get_circle`, `get_members`, `get_history`, `get_member_circles`, `circle_count`, `terms_hash`, `quote_payout` | none | Reads |

Events: `created`, `joined`, `left`, `order_set`, `confirmed`, `started`, `contributed`, `covered`,
`removed`, `paid_out`, `held_back`, `collateral_added`, `refunded`, `claimed`, `completed`,
`cancelled`. Error codes and their meaning: [`contracts/circle/src/error.rs`](contracts/circle/src/error.rs)
and [`packages/sdk/src/errors.ts`](packages/sdk/src/errors.ts).

## Tests

| What | Command | Where |
|---|---|---|
| Contract: forming, settlement named cases, guarantee (2,000 random circles), largest circle within Mainnet limits | `cargo test` | `contracts/circle/src/test/` |
| Bigger guarantee run (20,000 circles, about 20 minutes) | `GUARANTEE_CIRCLES=2500 cargo test guarantee` | `guarantee.rs` |
| Resource use of the compiled Wasm | `stellar contract build && cargo test --package circlesave-circle wasm_limits -- --ignored --nocapture` | [docs/LIMITS.md](docs/LIMITS.md) |
| SDK, keeper and app unit tests | `pnpm test` | `packages/*/test`, `apps/web/test` |
| Lint and types | `pnpm lint && pnpm typecheck` | |
| Browser tests on desktop and phone sizes (pages, keyboard, language, demo without wallet) | `pnpm --filter web build && pnpm e2e` | `apps/web/e2e` |
| Live testnet: smoke test | `pnpm --filter @circlesave/scripts run smoke` | `scripts/src/smoke.ts` |
| Live testnet: four wallets, full circle, one default (about four hours) | `pnpm --filter @circlesave/scripts run e2e:testnet` | `scripts/src/e2e-testnet.ts` |

CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs formatting, Clippy with warnings as
errors, contract tests, the Stellar CLI build and resource measurement, frozen install, lint,
typecheck, unit tests, the production build and Playwright on every push and pull request. The live
testnet tests run weekly in a separate workflow.

**Live four-wallet run, 22 December 2026 (circle 3):** four new wallets paid 1 USDC a round. Wallet 2
collected the pot in round 2 with 2 USDC held back, then stopped paying. Rounds 3 and 4 were settled
after their deadlines and both missed payments were covered from that held money, so wallet 2 was
not removed and wallets 3 and 4 still received full pots. After everyone collected, the contract
held nothing for the circle, and every wallet that paid all four rounds ended with exactly what it
started with (balance change 0.00 USDC). Transactions:
[create](https://stellar.expert/explorer/testnet/tx/bcc0eb26c4911480b0f89c2da298c7361408813a0ef53be42e7f28a8693800c6),
[round 3 settled](https://stellar.expert/explorer/testnet/tx/4c974a9f8f1c9d2d4f6908c80947dd4be0d18f1fa4a731edf6a572c304e24601),
[round 4 settled](https://stellar.expert/explorer/testnet/tx/688436450552d9c2d122627fd4774f8e71f881b340349f7ae4c6cee4898e6f85).

## Known limits and security status

- **Testnet only, unaudited.** Do not use it with real money. Report problems privately as described
  in [SECURITY.md](SECURITY.md).
- **Someone has to settle overdue rounds.** Anyone can, the app shows a button, and the keeper does
  it every 15 minutes, but the contract cannot act by itself.
- **Early recipients wait for part of their pot** unless they put down collateral. The app shows the
  amount before anyone agrees.
- **A member removed before their turn loses what they paid in.** The app shows this maximum before
  anyone agrees.
- **Network fees can be high on testnet.** Calls that store new data or let it grow (`create`,
  `join`, a settlement) pay storage rent, which rose sharply on testnet during 22 December 2026: a
  `create` cost 266.67 XLM that morning and a late settlement 227.51 XLM that evening, while a
  payment cost 0.001 XLM. The contract keeps data alive 120 days at a time, which multiplies this;
  [issue 19](docs/issues/19-lower-storage-rent.md) has a tested fix for the next deployment.
  [Measured fees](docs/LIMITS.md#network-fees).
- **Up to 20 members per circle**, so that settlement fits in one transaction
  ([measured](docs/LIMITS.md)).
- **French has not been reviewed by a native speaker** and is marked as needing review.
- **The invite secret becomes public at the first join.** Membership is still limited to the circle
  size and everyone must confirm the final list before the start.
- Full list: [docs/GUARANTEE.md#limits-of-the-guarantee](docs/GUARANTEE.md#limits-of-the-guarantee).

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Starter issues, each with context, what done looks like,
files to look at and how to test, are in [docs/issues/](docs/issues). Deployment is described in
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Licence

[MIT](LICENSE)
