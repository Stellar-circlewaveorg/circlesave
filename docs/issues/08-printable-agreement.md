# Printable circle agreement

**Suggested complexity:** Medium

## Context

Many groups keep a written record signed at a meeting. A printable page with the exact terms everyone confirmed would fit how groups already work and helps members who are not online often.

## Current behaviour

The terms are shown on the join page and in the circle page's agree panel, but there is no printable summary.

## What done looks like

- [ ] `/circle/[id]/agreement` renders a print-friendly page: circle id, contract address, amount, frequency, members in order with their turn dates, held-back amounts from `planCircle`, the terms hash, and a QR code linking to the public circle page.
- [ ] Print stylesheet: A4 and US Letter, black and white, no navigation.
- [ ] Available in every app language.
- [ ] Linked from the circle page.

## Files to look at

- `apps/web/app/circle/[id]/page.tsx`
- `packages/sdk/src/schedule.ts`
- `apps/web/components/QrCode.tsx`

## How to test

Playwright test that the page renders for the demo circle; print to PDF in Chrome and check it fits on one or two pages.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
