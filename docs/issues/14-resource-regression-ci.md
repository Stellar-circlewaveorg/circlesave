# Resource cost regression check in CI

**Suggested complexity:** Medium

## Context

Settlement must always fit in one transaction for a 20-member circle. A change that doubles its cost could pass review unnoticed until it hits a limit.

## Current behaviour

CI runs `wasm_limits`, which prints peak instructions, memory, entries, write bytes and event bytes per function (see docs/LIMITS.md), but does not compare them with anything.

## What done looks like

- [ ] `wasm_limits` writes its peaks to a JSON file.
- [ ] A committed baseline (`contracts/circle/limits-baseline.json`).
- [ ] CI fails if any peak grows more than 10% over the baseline, or exceeds 50% of a Mainnet limit, and prints a table of changes in the job summary.
- [ ] Documented in CONTRIBUTING.md: how to update the baseline on purpose.

## Files to look at

- `contracts/circle/src/test/limits.rs`
- `.github/workflows/ci.yml`
- `docs/LIMITS.md`

## How to test

Make a deliberately expensive change on a branch and see CI fail; revert and see it pass.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
