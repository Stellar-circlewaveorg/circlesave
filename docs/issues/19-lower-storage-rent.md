# Keep storage alive a week at a time to cut rent

**Suggested complexity:** Medium

## Context

Storage rent is charged per byte for every ledger an entry is kept alive. The contract extends
every entry it touches to 120 days, so each new circle prepays about four months of rent, and the
round history's growth is charged over that whole remaining lifetime. On 22 December 2026 testnet
rent rose sharply during the day: a `create` that cost 266.67 XLM in the morning was priced at
698 XLM in the evening, and a settlement at 227.51 XLM (measurements in
[docs/LIMITS.md](../LIMITS.md#network-fees)). Most circles need far less than 120 days between
uses; a one-hour demo circle needs hours.

## Current behaviour

`contracts/circle/src/storage.rs` extends instance and persistent entries to `120 * DAY_IN_LEDGERS`
whenever fewer than `60 * DAY_IN_LEDGERS` remain. New entries are extended straight away, because
the network's minimum lifetime for new entries (7 days) is below the 60-day threshold.

## What done looks like

- [ ] Instance and persistent entries are extended to 13 days when fewer than 6 days remain
      (`THRESHOLD = 6 * DAY_IN_LEDGERS`, `EXTEND_TO = 13 * DAY_IN_LEDGERS`), so new entries keep the
      network's 7-day minimum and no rent is prepaid beyond it.
- [ ] The test `storage_ttl_is_extended_on_use` in `test/forming.rs` is replaced by one that sets
      `min_persistent_entry_ttl` to 7 days, creates a circle, and checks that: the new entry is not
      extended; a use with more than 6 days left does not extend it; a use with fewer than 6 days
      left extends it to exactly 13 days. (This change and test were written and passed locally on
      22 December 2026, but could not be deployed that day because uploading the Wasm cost more
      than one transaction's maximum fee.)
- [ ] A circle whose entries were archived between rounds still works: the SDK restores them
      before the call (`CircleClient.invoke`). Add a live-testnet check, or document a manual one,
      where a call is made after the entries expire.
- [ ] Redeployed with `scripts/deploy-testnet.sh`, the demo circle re-run, and the fees in
      docs/LIMITS.md re-measured, before and after, on the same day.
- [ ] docs/ARCHITECTURE.md (Storage) and docs/DECISIONS.md updated.

## Files to look at

- `contracts/circle/src/storage.rs`
- `contracts/circle/src/test/forming.rs`
- `packages/sdk/src/client.ts` (`invoke`, `restore`)
- `docs/LIMITS.md`

## How to test

`cargo test`, then deploy to testnet and compare the fee charged for `create`, `join` and a late
`settle` with the old deployment at the same time (simulate both with `simulateTransaction`). The
rent price changes during the day, so compare side by side rather than with old numbers.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
