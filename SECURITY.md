# Security

## Status

CircleSave is **testnet software and has not been audited.** It runs only on the Stellar test
network with test money. Do not deploy it to mainnet or use it with real funds.

The contract has no admin and no upgrade function, so a bug in a deployed contract cannot be
patched: a fixed version is deployed as a new contract.

## Reporting a vulnerability

Please report privately through GitHub: open the repository's **Security** tab and choose
**Report a vulnerability**. Do not open a public issue for security problems.

Include the circle id, transaction hashes or a failing test if you have them. We aim to reply
within 7 days.

## What we most want to hear about

- Any way a member who paid every round can end with less than they paid in.
- Any way money can leave the contract other than through `settle`, `claim` or `leave`, or the
  contract's balance can fall below what it owes (collateral, unsettled payments and amounts
  to collect, across all circles).
- Any way to block a circle so that others cannot settle, collect or finish it.
- Ways the app could show something different from what is on-chain, or get a user to sign
  something other than what the screen describes.

## Known limits

See "Known limits and security status" in the [README](README.md) and [docs/GUARANTEE.md](docs/GUARANTEE.md).
