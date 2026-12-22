# Changelog

All notable changes to this project are written here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- Soroban contract managing many rotating savings circles in USDC, with no admin and no upgrade:
  create, join with a private invite secret, leave, set order, confirm exact terms, start,
  contribute, settle, add collateral, collect and cancel.
- Settlement that holds back from a recipient's pot whatever they still owe beyond their
  collateral, covers missed payments from collateral, removes members who cannot pay before their
  turn, refunds a round with nobody left to receive, and stores undeliverable payouts for later
  collection. Settled rounds are kept on-chain.
- Guarantee test over thousands of random circles, named cases, and measured resource limits.
- TypeScript SDK: reads, writes with automatic restore of archived data, events, terms hash,
  payout preview, invite links and calendar files.
- Web app in English and French (French marked as needing review): create, invite with link and
  QR code, agree to terms, pay with countdown and calendar reminders, timeline of protections,
  public circle page, personal record and a replay of a real testnet circle.
- Keeper that settles overdue rounds, run as a scheduled GitHub Action, with a fee limit per
  settlement.
- SDK fee guard (`maxFee`, `FeeTooHighError`) and a plain-language message in the app when the
  network fee is more than one transaction can carry.
- Testnet deployment script, demo circle, seed script, smoke test and a live four-wallet test.
