# Target savings mode without rotation

**Suggested complexity:** High

## Context

Some groups save together towards a date (school fees, a festival) and everyone takes their own money out at the end, with the group providing discipline rather than credit.

## Current behaviour

Every circle rotates: one member collects each round.

## What done looks like

- [ ] A circle type chosen at creation: rotating (today) or target. Existing circles are unaffected.
- [ ] In target circles, each round's payments stay credited to the payer; at completion each member can collect exactly what they paid in.
- [ ] Missed payments are recorded and visible; optional rule that a member who misses can be removed by the same deadline mechanism, getting their own money back.
- [ ] Guarantee for target circles stated and tested: every member gets back exactly what they paid in.
- [ ] Create page explains the difference in one sentence each.

## Files to look at

- `contracts/circle/src/lib.rs`
- `contracts/circle/src/types.rs`
- `docs/GUARANTEE.md`
- `apps/web/app/create/page.tsx`

## How to test

Named tests and a guarantee-style random test for target circles; a testnet circle with the seed script.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
