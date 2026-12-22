# Decisions

Choices made while building CircleSave, with the reason for each. The spec left these open.

## Contract

**1. One contract for all circles.** Some Stellar savings projects deploy one contract per circle.
A single contract means one address to verify, no factory, no per-circle deployment fee, and one
place for the guarantee tests to cover. Circles are isolated by id; a test runs several circles
side by side and checks their money never mixes.

**2. No admin, no upgrade, no pause.** Any of these would let someone move or freeze members'
money. A bug is fixed by deploying a new contract; existing circles finish on the old one.

**3. Members stored inside the circle entry.** With at most 20 members, one entry keeps every call
atomic and simple, and the measured cost of the largest circle is far below network limits
([LIMITS.md](LIMITS.md)). The history of settled rounds is a separate entry so that payments do not
rewrite it.

**4. Settled rounds stored on-chain.** RPC nodes keep events for about a week. The timeline on the
circle page and the personal record must still work months later, so each settlement appends a
`RoundRecord` (who paid, who was covered or removed, recipient, pot, held back, payout, delivered).

**5. The last payment settles the round.** A Stellar transaction carries one contract call, and
asking the last payer to sign twice would be poor. So `contribute` settles the round itself when it
is the last payment due. After the deadline, anyone can call `settle`.

**6. Deadlines keep the agreed schedule.** A round settled early by the last payment does not move
the next deadline earlier, so members can plan around the dates they agreed to. If settlement
happens more than a whole round late, the next round gets a full round from then, so nobody gets a
deadline that has already passed.

**7. Terms hash = SHA-256 of the XDR of a `Terms` struct.** Circle id, token, contribution, round
length, size and order. XDR is deterministic and the SDK can produce identical bytes; a test vector
in both the contract and SDK tests keeps them in step. The circle id is included so a confirmation
cannot be replayed on another circle.

**8. Invite secret: 16 random bytes, only the SHA-256 stored.** Enough to be unguessable, short
enough for a QR code. The secret travels in the URL fragment, never sent to a server. It becomes
public at the first join, which the app says plainly; membership is still limited to the circle
size and everyone must confirm the final list before the circle can start.

**9. The organiser joins at `create` and cannot leave.** The organiser cancels instead, which
returns everyone's collateral. This avoids circles with no organiser.

**10. Extra events.** Besides the events in the spec, the contract emits `collateral_added` and
`refunded`, so the activity list can explain every movement of money.

**11. Any token at contract level, USDC in the app.** The contract takes a token address so it can
be tested with any Stellar Asset Contract. The app creates only testnet USDC circles and shows a
warning with no actions for circles using any other token, since the guarantee assumes an honest
token.

**12. Round length 1 hour to 92 days; size 2 to 20.** One hour lets people try a circle in an
afternoon; 92 days covers quarterly groups. The size limit keeps settlement within one transaction.

## SDK and app

**13. No server.** The app reads the chain directly through a public RPC node. There is nothing to
host besides static files, nothing that can lie about balances, and no user data stored anywhere.

**14. Reads come from ledger entries, not simulation.** `getLedgerEntries` is one cheap request
per page load and works without an account. Payout quotes and the terms hash are computed locally with code that mirrors the
contract, and the smoke test checks them against the contract on testnet.

**15. Writes restore archived data first.** If simulation reports archived entries, the SDK sends
a restore transaction before the real one, so an old circle never gets stuck.

**16. Wallet: Stellar Wallets Kit with its default modules,** loaded on first use so pages that only
read (the demo, a shared circle page) do not download wallet code.

**17. French is marked "needs review".** It was written without review by a native speaker.
The language menu says so and a notice appears when it is selected, as the spec requires.

**18. Polling every 15 seconds, only while the tab is visible.** Low data use on phones, and fresh
enough for one-hour rounds.

## Testing

**19. Test environment with Mainnet limits enforced and snapshots off.** Every contract test fails
if a call goes over a network limit. Snapshot files are not written, which keeps thousands of
random circles fast; dependencies are compiled with optimisation in the dev profile for the same
reason.

**20. Guarantee test split into 8 shards.** Cargo runs them in parallel. 2,000 circles by default
keep CI around two minutes; the size is configurable for larger runs.

**21. Live-testnet tests in a separate, weekly workflow.** A network problem must not block pull
requests. The four-wallet test needs about four hours because rounds keep their one-hour schedule.

**22. Playwright uses its own Chromium in CI;** `PLAYWRIGHT_CHROMIUM_PATH` lets a machine with a
preinstalled browser use that instead.

## Deployment and operations

**23. Deploy with the JavaScript SDK, build with the Stellar CLI.** `stellar contract build`
produces the Wasm; `scripts/src/deploy.ts` uploads it and creates the contract, then records the
hashes in `deployments/testnet.json`, which the app reads. One command, `scripts/deploy-testnet.sh`,
does everything, because testnet is reset from time to time.

**24. Test USDC bought on the testnet exchange.** The Circle faucet needs a browser, so the demo
and test wallets buy testnet USDC with Friendbot XLM using a path payment. The app links to the
Circle faucet for people.

**25. Testnet keys in `.secrets/`, never committed.** Scripts create keys on first use and keep
them in a git-ignored file with owner-only permissions, so runs can resume. `.env` can override
them.

**26. Keeper: every 15 minutes, 50 XLM key.** Frequent enough for one-hour rounds. The key is
funded from the deployer with 50 XLM rather than Friendbot's 10,000, so it is worth little if it
leaks, and it can do nothing anyone else cannot.

**27. Hosting on Vercel,** as the spec asks. The app is static apart from two dynamic routes and
needs no environment variables; the contract comes from `deployments/testnet.json`.

**28. Pinned toolchains.** Rust 1.97.0 (`rust-toolchain.toml`), Node 22.24.0 (`.nvmrc`), pnpm
10.28.0 (`packageManager`), TypeScript 6.0.3 (the newest that typescript-eslint 8 supports).

**29. MIT licence, copyright "CircleSave contributors".**

**30. Storage kept alive 120 days on each use; to be shortened.** The deployed contract extends
every entry it touches to 120 days, chosen so a circle with the longest round (92 days) never
expires between rounds. Measured on testnet, this prepays far more rent than most circles need,
and rent rose sharply during 22 December 2026. A week-at-a-time policy was written and tested but
could not be deployed that day (uploading the Wasm cost more than one transaction's maximum fee),
so the source still matches the deployed Wasm and the change is
[issue 19](issues/19-lower-storage-rent.md).

**31. Fee limits.** The SDK refuses to build a transaction whose fee is above the per-transaction
maximum or the caller's `maxFee`, with an error the app shows in plain words. The keeper uses a
limit of 25 XLM per settlement (`KEEPER_MAX_FEE_XLM`) so a fee spike cannot drain its low-balance
key; settlements over it are reported as warnings, not failures, because anyone can still settle.
