# Bid for an early turn, with the discount shared

**Suggested complexity:** High

## Context

In many savings groups an early turn is worth something, and members bid for it: the winner takes a slightly smaller pot and the difference is shared by the others. This is common in chit funds and some tontines.

## Current behaviour

Turns follow the fixed order agreed before the start. There is no way to express that an early turn is worth more.

## What done looks like

- [ ] Optional circle setting at creation: `bidding: bool`. Existing circles and the default behave exactly as today.
- [ ] In bidding circles, before each round's payout, waiting members can submit a discount (in token units); the highest discount receives this round.
- [ ] The discount is split equally among the other members still in the circle and added to their claimable amount.
- [ ] The held-back rule is applied to the discounted pot. The guarantee (a member who pays every round gets back at least what they paid in) still holds and is tested.
- [ ] `/create` explains bidding in plain words with a worked example; the circle page shows bids and the result.
- [ ] docs/GUARANTEE.md is updated with the argument for bidding circles.

## Files to look at

- `contracts/circle/src/lib.rs` (settle_round)
- `contracts/circle/src/test/guarantee.rs`
- `docs/GUARANTEE.md`
- `apps/web/app/create/page.tsx`

## How to test

New named tests for bidding (tie, no bids, only one waiting member). Extend the guarantee test with random bids. Run a bidding circle on testnet with the seed script.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
