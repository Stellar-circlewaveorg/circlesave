# Payment streak badges from on-chain history

**Suggested complexity:** Medium

## Context

A visible record of reliable payment helps a member be trusted by a new group, and is the kind of proof savings groups value.

## Current behaviour

`/me` shows counts of completed circles, on-time payments and covered payments, computed from `get_history` (`apps/web/lib/record.ts`).

## What done looks like

- [ ] Badges such as "10 payments on time in a row" and "3 circles completed without a covered payment", computed only from on-chain history.
- [ ] A public, shareable page `/member/[address]` showing the badges and the circles they come from, each linked to its circle page so anyone can check.
- [ ] No badge for anything that cannot be verified on-chain.
- [ ] Unit tests for the streak calculation.

## Files to look at

- `apps/web/lib/record.ts`
- `apps/web/test/record.test.ts`
- `apps/web/app/me/page.tsx`

## How to test

`pnpm --filter web test`; check the page for a demo member's address on testnet.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
