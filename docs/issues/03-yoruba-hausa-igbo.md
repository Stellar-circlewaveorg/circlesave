# Yoruba, Hausa and Igbo translations, reviewed by native speakers

**Suggested complexity:** Medium

## Context

Ajo and esusu are Yoruba words; many of the people who save this way are more comfortable in Yoruba, Hausa or Igbo than in English.

## Current behaviour

The app is available in English and French. Languages are listed in `LOCALES` in `apps/web/lib/i18n.tsx`; a language with `reviewed: false` is labelled "needs review".

## What done looks like

- [ ] `messages/yo.json`, `messages/ha.json` and `messages/ig.json` with every key from `en.json`.
- [ ] Each file reviewed by a native speaker other than the translator, named (with permission) in the pull request.
- [ ] Money words follow how savings groups actually speak (for example, the local word for the pot and for a turn).
- [ ] Languages added to `LOCALES` with `reviewed: true` only after review.
- [ ] The translation parity test (`apps/web/test/messages.test.ts`) covers the new files.

## Files to look at

- `apps/web/messages/`
- `apps/web/lib/i18n.tsx`
- `apps/web/test/messages.test.ts`

## How to test

`pnpm --filter web test` (same keys and {variables} in every language). Switch language in the header and walk through `/`, `/create`, `/join/4#s=...` from the seed script, `/circle/1` and `/demo` on a phone screen.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
