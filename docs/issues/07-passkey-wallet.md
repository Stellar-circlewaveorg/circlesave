# Passkey smart wallet sign-in

**Suggested complexity:** High

## Context

Installing a browser wallet extension and writing down a secret phrase is the biggest barrier for the people CircleSave is for. A passkey (Face ID, fingerprint) smart wallet would let them start in seconds.

## Current behaviour

Users connect through Stellar Wallets Kit (`apps/web/lib/wallet.tsx`), which supports extension and mobile wallets with `G...` accounts.

## What done looks like

- [ ] Option to create or sign in with a passkey smart wallet (`C...` address), built on a maintained Stellar passkey library, with the choice documented in docs/DECISIONS.md.
- [ ] Joining, paying and collecting work with a `C...` address end to end on testnet. The contract already accepts any `Address`; check `require_auth` flows and the USDC balance check (`UsdcCheck.tsx`) for contract accounts.
- [ ] Clear explanation of recovery: what happens if the phone is lost.
- [ ] Playwright test that the option renders; manual testnet test documented in the PR.

## Files to look at

- `apps/web/lib/wallet.tsx`
- `apps/web/components/UsdcCheck.tsx`
- `packages/sdk/src/client.ts` (balance, canReceive)

## How to test

Create a circle with a passkey wallet and a classic wallet on testnet, complete a round, and collect.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
