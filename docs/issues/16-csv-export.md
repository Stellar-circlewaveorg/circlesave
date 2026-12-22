# CSV export for organisers

**Suggested complexity:** Medium

## Context

Organisers often keep their own records in a spreadsheet or report to a group meeting.

## Current behaviour

All data is visible on the circle page, but there is no export.

## What done looks like

- [ ] "Download CSV" on the circle page: one row per member per round from `get_history` (paid, covered, removed, received, held back) plus a members sheet.
- [ ] Amounts as decimal strings with 7 decimals, never floating point.
- [ ] Built in the browser; no server.
- [ ] Unit tests for the CSV builder, including commas and quotes in values.

## Files to look at

- `packages/sdk/src/codec.ts` (RoundRecord)
- `apps/web/app/circle/[id]/page.tsx`

## How to test

Unit tests; download the CSV for the demo circle and open it in a spreadsheet.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
