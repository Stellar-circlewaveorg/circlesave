# Replace a member before they receive a pot

**Suggested complexity:** High

## Context

People move, lose jobs or fall ill. Today a member who cannot continue either keeps paying or is eventually removed and loses what they paid in. Groups usually let someone else take over the spot.

## Current behaviour

Membership is fixed after `start`. A member who stops paying before receiving is removed and their turn is skipped.

## What done looks like

- [ ] `propose_replacement(member, circle_id, newcomer)` and `accept_replacement(newcomer, circle_id)`; the newcomer pays the leaving member the amount they have paid in so far (atomically, inside the contract) and takes over their position, collateral and obligations.
- [ ] Only for members who have not received and are not removed; not during a round where the member already paid.
- [ ] Other members must agree: each confirms the new terms hash, as in forming. The app shows what changes.
- [ ] Events and timeline entries for the replacement.
- [ ] Guarantee test includes random replacements.

## Files to look at

- `contracts/circle/src/lib.rs`
- `contracts/circle/src/test/`
- `packages/sdk/src/terms.ts`
- `apps/web/components/circle/Actions.tsx`

## How to test

Named tests (replacement then default, replacement of the next recipient, refusal cases) and the guarantee test. Testnet run with the seed script and two wallets.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
