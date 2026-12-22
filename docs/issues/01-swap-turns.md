# Swap turns by mutual agreement

**Suggested complexity:** High

## Context

Plans change: someone due to collect in round 5 may need money now, and someone due in round 2 may be happy to wait. Today the order is fixed once the circle starts.

## Current behaviour

The payout order can only change while the circle is forming (`set_order`, organiser only, resets all confirmations). Once `start` is called, the order in `Circle.members` is final.

## What done looks like

- [ ] New contract functions `propose_swap(member, circle_id, other)` and `accept_swap(other, circle_id, proposer)`; a proposal expires at the end of the current round.
- [ ] Only two members who have not yet received can swap, and never the current round's recipient once anyone has paid this round.
- [ ] After a swap, the held-back rule still applies at each payout (it is computed at settlement, so no special case should be needed); a test shows it.
- [ ] `swap_proposed` and `swapped` events; the swap appears on the circle timeline.
- [ ] Circle page: a member can propose a swap from the member list and the other member sees and accepts it.
- [ ] The guarantee test randomly performs swaps and still passes.

## Files to look at

- `contracts/circle/src/lib.rs`
- `contracts/circle/src/types.rs`
- `contracts/circle/src/events.rs`
- `contracts/circle/src/test/guarantee.rs`
- `packages/sdk/src/client.ts`
- `apps/web/components/circle/Members.tsx`

## How to test

`cargo test` including a named test for swap plus the guarantee test with swaps; run `GUARANTEE_CIRCLES=2500 cargo test guarantee` once. In the app, swap two members of a seeded circle (`pnpm --filter @circlesave/scripts run seed`) on testnet.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
