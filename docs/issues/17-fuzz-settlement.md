# Fuzz target for settlement

**Suggested complexity:** High

## Context

The guarantee test uses a hand-written random generator. A coverage-guided fuzzer explores sequences of calls that random generation might never reach.

## Current behaviour

`contracts/circle/src/test/guarantee.rs` runs thousands of random circles with fixed behaviour models.

## What done looks like

- [ ] A `cargo fuzz` target (or `proptest` state machine) that drives arbitrary sequences of `join`, `leave`, `set_order`, `confirm`, `start`, `contribute`, `add_collateral`, `settle`, `claim` and time jumps against one contract with several circles.
- [ ] After every call it checks the accounting rule; at completion, the guarantee.
- [ ] Documented in CONTRIBUTING.md, with how to run it for an hour; any crash found is turned into a named test.
- [ ] A short run in the weekly scheduled workflow.

## Files to look at

- `contracts/circle/src/test/guarantee.rs`
- `contracts/circle/src/test/mod.rs` (Setup, books check)
- `Soroban fuzzing guide in the Stellar docs`

## How to test

Run the fuzzer for at least an hour locally and report the coverage; CI runs a short version.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
