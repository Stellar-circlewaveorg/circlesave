# Low-bandwidth image and font audit

**Suggested complexity:** Medium

## Context

Many users pay for data by the megabyte on slow connections. Every kilobyte on first load matters.

## Current behaviour

The app uses the system font stack and no images apart from QR codes, and loads the wallet kit only when needed, but the bundle size has not been measured or budgeted.

## What done looks like

- [ ] Measure first-load JavaScript and transfer size for each page on a throttled 3G profile; write the numbers in docs.
- [ ] Remove or defer anything not needed for first paint (for example, the QR code library on pages that do not show one).
- [ ] A size budget checked in CI that fails if first-load JavaScript for `/circle/[id]` grows by more than 10%.
- [ ] Results before and after in the PR.

## Files to look at

- `apps/web/next.config.ts`
- `apps/web/components/QrCode.tsx`
- `apps/web/lib/wallet.tsx`
- `.github/workflows/ci.yml`

## How to test

`pnpm --filter web build` output sizes; Lighthouse with mobile throttling before and after.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
