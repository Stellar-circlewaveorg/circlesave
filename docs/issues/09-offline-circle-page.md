# Offline-friendly circle page

**Suggested complexity:** Medium

## Context

Members often have patchy mobile data. They should be able to open their circle and see the last known state, clearly marked as such, when offline.

## Current behaviour

Every circle page fetches from the RPC node on load and every 15 seconds. Offline, it shows an error.

## What done looks like

- [ ] A service worker caches the app shell and the last circle data per circle in IndexedDB.
- [ ] Offline, the page shows the cached state with "Last updated <time>, you are offline" and disables actions.
- [ ] No stale data is ever shown without the label.
- [ ] A web app manifest makes the app installable on Android and iOS home screens.

## Files to look at

- `apps/web/lib/hooks.ts` (usePolling, useCircle)
- `apps/web/app/circle/[id]/page.tsx`
- `apps/web/next.config.ts`

## How to test

Playwright test using `context.setOffline(true)` after a first load. Manual test on a phone in airplane mode.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
