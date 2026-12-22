# Contributing to CircleSave

Thank you for helping. CircleSave holds other people's savings, even if only test money for now,
so changes are judged first on whether they keep the guarantee: **a member who makes every payment
always receives at least as much as they paid in.**

## Find something to work on

Open issues are written with context, current behaviour, what done looks like, files to look at and
how to test. Drafts of the starter issues are in [`docs/issues/`](docs/issues). Comment on an issue
before starting so two people do not do the same work.

## Set up

You need Rust (the version in `rust-toolchain.toml` is installed automatically by rustup), the
Stellar CLI 30.1.0, Node 22.12 or newer (`.nvmrc`) and pnpm 10 (`corepack enable`).

```bash
pnpm install
pnpm run build:sdk
cargo test
pnpm test
pnpm dev
```

The app runs at http://localhost:3000 against the contract in `deployments/testnet.json`.

## Before you open a pull request

Run what CI runs. All of it must pass; CI never hides a failure.

```bash
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test
stellar contract build
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter web build
pnpm e2e
```

On a machine with Chromium already installed, point Playwright at it with
`PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome pnpm e2e`. Otherwise run
`pnpm --filter web exec playwright install chromium` once.

## Rules

- **Contract changes** need a named test in `contracts/circle/src/test/` and must keep
  `guarantee.rs` passing. Run it bigger before you ask for review:
  `GUARANTEE_CIRCLES=2500 cargo test guarantee` (20,000 circles, about 20 minutes).
  If you change settlement, update `docs/GUARANTEE.md`.
- **Resource use:** if you touch the contract, run
  `stellar contract build && cargo test --package circlesave-circle wasm_limits -- --ignored --nocapture`
  and update the table in `docs/LIMITS.md` if the numbers moved.
- **Money is `bigint`** in TypeScript and `i128` in Rust. Never use floating point for amounts.
- **Text in the app** goes in `apps/web/messages/en.json` and `fr.json`. A new language is shown
  as "needs review" until a native speaker has reviewed it (`reviewed` in `apps/web/lib/i18n.tsx`).
- **Plain words:** say "network fee", not "gas"; "collect", not "claim tokens".
- **Docs describe what works today.** Ideas belong in issues.
- **No secrets.** Keys live in `.env` or `.secrets/`, both ignored by git.
- Keep commits small, with messages that say why.

## Code of conduct

Everyone taking part agrees to the [code of conduct](CODE_OF_CONDUCT.md).
