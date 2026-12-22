# Swahili translation, reviewed

**Suggested complexity:** Medium

## Context

Chama groups in Kenya and Tanzania are among the largest savings-group traditions in the world.

## Current behaviour

English and French only.

## What done looks like

- [ ] `messages/sw.json` with every key, reviewed by a native speaker other than the translator.
- [ ] Uses the words chama members use (for example for contribution and turn).
- [ ] Added to `LOCALES` with `reviewed: true` after review; until then `reviewed: false` so it shows as needing review.
- [ ] Translation parity test passes.

## Files to look at

- `apps/web/messages/`
- `apps/web/lib/i18n.tsx`

## How to test

`pnpm --filter web test`; manual walk-through of every page in Swahili on a narrow screen, checking nothing overflows.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
