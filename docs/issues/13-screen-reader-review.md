# Screen reader review and fixes

**Suggested complexity:** Medium

## Context

People with visual impairments save in groups too, and money apps must be usable without sight.

## Current behaviour

Pages use semantic headings, labelled buttons, a skip link and live regions for transaction progress. Playwright checks keyboard access to the skip link, but no full screen reader review has been done.

## What done looks like

- [ ] Full pass with NVDA (Windows) and VoiceOver (iOS) through create, join, pay, settle and collect, written up in the PR.
- [ ] Every problem found fixed, or filed as a follow-up issue with details.
- [ ] Automated accessibility checks (axe-core through Playwright) added for every page, failing CI on serious violations.

## Files to look at

- `apps/web/components/ui.tsx`
- `apps/web/components/TxStatus.tsx`
- `apps/web/e2e/pages.spec.ts`

## How to test

`pnpm e2e` with the new axe checks; the manual review notes in the PR.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
