# Show amounts in local currency with source and time

**Suggested complexity:** Medium

## Context

"10 USDC" means little to someone who thinks in naira, cedis or CFA francs. Showing an approximate local amount helps people judge what they are agreeing to.

## Current behaviour

All amounts are shown in USDC only.

## What done looks like

- [ ] Optional display currency chosen in settings (stored locally).
- [ ] Rates from a free public source chosen and documented in docs/DECISIONS.md; each converted amount shows the source and time of the rate, and "approximate".
- [ ] USDC stays the primary amount; conversion never affects what is signed.
- [ ] Works with no rate available (shows USDC only).

## Files to look at

- `apps/web/lib/format.ts`
- `apps/web/components/ScheduleTable.tsx`
- `apps/web/app/join/[id]/page.tsx`

## How to test

Unit tests for formatting with fixed rates; Playwright test with the rate request mocked to fail.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
