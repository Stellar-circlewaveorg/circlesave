# Architecture

CircleSave has no server. The browser talks to a Stellar RPC node, and the contract is the only
place where state and money live.

```mermaid
flowchart LR
  subgraph Browser
    W[Web app<br/>Next.js, apps/web]
    K[Wallet<br/>via Stellar Wallets Kit]
  end
  subgraph "Stellar testnet"
    R[RPC node<br/>soroban-testnet.stellar.org]
    C[CircleSave contract<br/>contracts/circle]
    U[USDC<br/>Stellar Asset Contract]
  end
  S[SDK<br/>packages/sdk]
  KP[Keeper<br/>packages/keeper,<br/>scheduled GitHub Action]
  W --> S
  S -- "read: getLedgerEntries<br/>write: simulate, sign, send" --> R
  W -- "sign transaction" --> K
  R --> C
  C -- "transfer, try_transfer" --> U
  KP --> S
```

## Contract (`contracts/circle`)

One contract manages every circle. It has no admin, no upgrade and no pause: nobody, including the
organiser or the people who deployed it, can move members' money.

| File | Purpose |
|---|---|
| `lib.rs` | Public functions and settlement (`settle_round`) |
| `types.rs` | `Circle`, `Member`, `RoundRecord`, `PayoutQuote`, `Terms`, size and round limits |
| `storage.rs` | Storage keys and time-to-live extension |
| `events.rs` | One event struct per event, published with `#[contractevent]` |
| `error.rs` | 22 error codes, mirrored in the SDK with plain-language messages |
| `test/` | Forming, settlement, guarantee and limits tests |

**Storage.** `NextId` is instance storage. Each circle has a persistent `Circle(id)` entry (with
its members inline, at most 20) and a persistent `History(id)` entry with one `RoundRecord` per
settled round. `MemberCircles(address)` lists the circles a wallet is in, for the personal page.
Every entry a call reads or writes has its time-to-live extended to about 120 days when it falls
below about 60 days. Archived entries are restored by the SDK before a write.

**Lifecycle.**

```mermaid
stateDiagram-v2
  [*] --> Forming: create (organiser joins first)
  Forming --> Forming: join / leave / set_order (confirmations reset) / confirm
  Forming --> Cancelled: cancel (organiser; collateral becomes collectable)
  Forming --> Active: start (anyone, when full and everyone confirmed)
  Active --> Active: contribute / add_collateral / settle (next round)
  Active --> Completed: settle (everyone active has received, or refund)
  Completed --> [*]: claim (each member collects what is held)
  Cancelled --> [*]: claim
```

**Terms.** `confirm` takes the SHA-256 of the circle's terms: circle id, token, contribution,
round length, size and the payout order (the XDR of the `Terms` struct). The app computes the same
hash locally (`packages/sdk/src/terms.ts`, checked against a test vector shared with the contract)
and shows those exact terms before the member signs. `join`, `leave` and `set_order` reset all
confirmations, so any change needs everyone to agree again.

**Invites.** The organiser's browser makes a 16-byte random secret and stores only its SHA-256 on
the circle. The invite link carries the secret in the URL fragment (`/join/7#s=...`), which
browsers never send to a server. `join` checks the secret, so it becomes public on-chain at the
first join; the app tells the organiser to start promptly.

**Settlement** is described step by step in [GUARANTEE.md](GUARANTEE.md). The last `contribute`
of a round settles it in the same transaction; after the deadline anyone can call `settle`.

## SDK (`packages/sdk`)

A typed client the app, keeper and scripts all share. Amounts are `bigint` throughout.

| Module | Purpose |
|---|---|
| `client.ts` | `CircleClient`: reads straight from ledger entries (`getLedgerEntries`), so loading a page costs no simulation; writes simulate, restore archived entries if needed, ask the wallet to sign, send and wait |
| `codec.ts` | Decode `Circle`, `RoundRecord` and quotes from contract values |
| `terms.ts` | Terms hash, identical to the contract's |
| `schedule.ts` | Full schedule preview and payout quote, mirroring the contract (checked against it on testnet by `scripts/src/smoke.ts`) |
| `invite.ts` | Invite secret, hash and link |
| `ics.ts` | Calendar file with one event and two reminders per round |
| `events.ts` | Event decoding; the client follows the RPC cursor across the node's scan window |
| `errors.ts` | Contract error codes to plain-language messages |

## Web app (`apps/web`)

Next.js 16 with the App Router. Every page that shows a circle is a client component reading the
chain through the SDK and refreshing every 15 seconds while the tab is visible. The wallet kit is
loaded only when needed. There is no backend, database or analytics.

| Page | What it does |
|---|---|
| `/` | What CircleSave is, in plain words |
| `/create` | Amount, size and frequency, full schedule preview, then create; shows the invite link and QR code |
| `/join/[id]` | Reads the secret from the fragment, shows terms, maximum loss and held-back amount for the next spot, optional collateral, then join |
| `/circle/[id]` | Public page anyone can check: members, current round with countdown, actions for the connected member (agree, start, pay, settle, add collateral, collect, leave, cancel, reorder), calendar download, timeline of settled rounds and recent activity |
| `/me` | Personal record: circles completed, on-time payments, payments covered, money held and ready to collect |
| `/demo` | Step-by-step replay of the real testnet demo circle, no wallet needed |
| `/how-it-works`, `/legal` | Explanation and safety note |

Text lives in `messages/en.json` and `messages/fr.json`. A language marked `reviewed: false` in
`lib/i18n.tsx` is labelled "needs review" in the language menu and shows a notice.

## Keeper (`packages/keeper`)

Scans every circle and calls `settle` on each round past its deadline. Settling is open to anyone,
so the keeper holds no special rights; it only pays network fees from a low-balance testnet key.
It runs every 15 minutes as `.github/workflows/keeper.yml`.

## Scripts (`scripts`)

| Script | Purpose |
|---|---|
| `deploy-testnet.sh` | Build, deploy, run the demo circle and the smoke test; records everything in `deployments/testnet.json` |
| `src/deploy.ts` | Upload the Wasm and create the contract |
| `src/demo.ts` | The four-member demo circle with one-hour rounds; resumable |
| `src/seed.ts` | A joinable circle for trying the app with your own wallet |
| `src/smoke.ts` | Checks that the SDK's terms hash and payout quotes match the deployed contract |
| `src/e2e-testnet.ts` | Four new wallets run a full circle with one default; run weekly by `.github/workflows/testnet.yml` |
| `src/keeper-key.ts` | Creates the keeper's low-balance account |
