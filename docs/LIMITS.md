# Resource limits

Circles have 2 to 20 members. 20 is the limit because every call that touches a circle must fit
in one Stellar transaction, and settlement of a 20-member circle reads and writes every member.

## How it is measured

[`contracts/circle/src/test/limits.rs`](../contracts/circle/src/test/limits.rs) runs the largest
circle, 20 members, through two full lives. In the first, everyone joins with collateral, the
order is changed, everyone confirms, and every round is settled by its last payment. In the
second, only the organiser pays: round 1 covers 19 members from collateral, and later rounds,
settled after the deadline, remove members, which emits the most events.

- `largest_circle` runs in every `cargo test`. The test environment enforces Mainnet resource
  limits on every call, so a call over any limit fails the test.
- `wasm_limits` (ignored by default, run in CI after `stellar contract build`) runs the same
  circle against the compiled Wasm, so the numbers include VM costs, and prints the peak for each
  function:

```bash
stellar contract build
cargo test --package circlesave-circle wasm_limits -- --ignored --nocapture
```

## Measured peaks, 20-member circle

Measured on 22 December 2026 with soroban-sdk 30.1.0 and the 27,115-byte Wasm deployed to testnet.

| Call | CPU instructions | Memory (bytes) | Ledger entries | Write bytes | Event bytes |
|---|---:|---:|---:|---:|---:|
| `create` | 691,978 | 1,265,514 | 10 | 1,272 | 300 |
| `join` (with collateral) | 2,596,816 | 1,498,833 | 15 | 8,488 | 424 |
| `set_order` | 10,415,818 | 1,517,445 | 7 | 7,884 | 96 |
| `confirm` | 2,023,161 | 1,438,739 | 7 | 7,884 | 152 |
| `start` | 1,399,702 | 1,379,353 | 4 | 7,812 | 128 |
| `contribute` | 2,378,364 | 1,641,428 | 12 | 8,332 | 448 |
| `contribute` (last payment, settles the round) | 5,885,664 | 2,074,443 | 16 | 17,884 | 1,132 |
| `settle` (after the deadline, many missed payments) | 3,757,736 | 1,812,011 | 11 | 9,336 | 4,636 |
| `claim` | 2,022,144 | 1,647,461 | 12 | 8,336 | 420 |
| `get_circle` | 737,987 | 1,300,360 | 3 | 0 | 0 |
| `get_history` | 621,393 | 1,294,822 | 3 | 0 | 0 |
| **Mainnet limit per transaction** | **400,000,000** | **41,943,040** | **400** | **132,096** | **16,384** |

The heaviest call uses under 3% of the CPU limit (`set_order`, which checks the new order against
every member), and the largest write is under 14% of the write limit (settlement, which writes the
circle and its growing round history). Event size, at 28% of the limit for a settlement with many
missed payments, is the closest to its limit.

## Why `get_history` stays small

The circle record and its round history are separate storage entries. Only settlement writes the
history (the entry grows by one round each time); payments, confirmations and claims never touch it.
A 20-member circle has at most 20 rounds.

## Fees

Measured fees are not listed here: the SDK's local fee estimate overstates rent for new entries.
Real fees are visible on the explorer for every transaction in `deployments/testnet.json`.
