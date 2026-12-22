# The guarantee

> **A member who makes every payment always receives at least as much as they paid in.**

This page explains the rule that makes this true, why it holds, how it is tested, and where it
stops. CircleSave is **testnet software and unaudited**; tests and reasoning are not an audit.

## The problem

In a rotating savings circle (ajo, esusu, susu, tanda, chit fund, ROSCA) everyone pays the same
amount each round and one person collects the whole pot. The person who collects first has
received everything they will ever get. If they then stop paying, the people later in line are
short, and the last person, who waited the longest, loses most.

Groups manage this with trust and social pressure. CircleSave adds one rule enforced by the
contract.

## The rule

> Before a pot is paid out, the contract checks that the recipient has enough collateral to cover
> every payment they still owe. If not, it holds back the missing part from the pot as their
> collateral.

The held-back money is the recipient's own. It is returned when the circle ends, minus any
payments it had to cover. A recipient who keeps paying gets all of it back.

Example from the demo circle (4 people, 10 USDC each round): in round 1 Amara collects a pot of
40 USDC but still owes 3 × 10 = 30 USDC and has no collateral, so 30 USDC is held back and Amara
receives 10 USDC now. When Amara later stops paying, each missed payment is taken from those 30
USDC and nobody else is short.

Adding collateral up front, or taking a later turn, reduces what is held back.

## Settlement, step by step

`settle` runs when everyone still in the circle has paid (the last `contribute` triggers it), or by
anyone once the deadline has passed. It follows this order
(`settle_round` in [`contracts/circle/src/lib.rs`](../contracts/circle/src/lib.rs)):

1. For each active member who has not paid this round, take the contribution from their collateral
   (`covered` event).
2. If their collateral is not enough and they have **not** received a pot, they are removed. Their
   remaining collateral goes into this round's pot (`removed` event, with the amount forfeited).
3. If they **have** received a pot, their collateral always covers the payment, because of step 6.
   Any other case stops the transaction with `InvariantBroken`; the tests show it never happens.
4. The recipient is the next active member in order who has not received. A removed member's turn
   is skipped, so the circle becomes one round shorter.
   If nobody is left to receive (the last person in line was removed this round), this round's
   payments go back to those who paid, any collateral taken in step 2 goes back to the member it
   came from, everything is made collectable, and the circle completes (`refunded` event).
5. The pot is everything collected this round.
6. `still_owed = contribution × (active members who have not received, not counting the recipient)`.
   `held_back = max(0, still_owed − recipient's collateral)`. The held-back amount moves into the
   recipient's collateral (`held_back` event).
7. `pot − held_back` is sent to the recipient with `try_transfer`. If the transfer fails (for
   example, no USDC trustline), the amount is stored for the recipient to collect later. One
   member's wallet problem never blocks the group (`paid_out` event with `delivered`).
8. If every active member has received, the circle completes and all collateral becomes
   collectable. Otherwise the next round starts. The next deadline keeps the agreed schedule;
   only if settlement was more than a whole round late does the next round get a full round from
   the time of settlement.

Every settled round is also stored on-chain (`get_history`), because RPC nodes keep events for only
about a week.

## Why it holds

Let `c` be the contribution. Call a member *waiting* if they are active and have not received.

**Invariant A: someone who has received always has collateral for every payment still owed.**
At the moment a member receives, step 6 makes their collateral at least `c × w`, where `w` is the
number of members still waiting after them. Each later round pays one waiting member (or removes
some and ends), so at most `w` more rounds happen, and each takes at most `c` from their collateral.
So step 1 can always cover them, and step 3's error is unreachable.

**Invariant B: someone who has received is never removed.** Removal (step 2) applies only to
members who have not received. Together with A, everyone who has received stays active to the end.

**The pot a paying member receives is at least everything they pay.** Take a member M who pays
every round, and the round `k` in which M receives.

- M is never removed, because removal only follows a missed payment.
- M does receive: a refunded round (step 4) only happens when nobody is waiting, and M is waiting
  until M receives.
- In round `k`, the `k − 1` members who received earlier are all still active (Invariant B) and
  each puts in `c`, paid or covered (Invariant A). M and every other member still waiting after
  removals also put in `c`. So `pot ≥ c × (k − 1 + W)`, where `W` is the number of members waiting
  after this round's removals, M included.
- The circle runs at most `W` rounds from round `k` on (each round pays one waiting member), so it
  has at most `k − 1 + W` rounds in total, and M pays at most `c × (k − 1 + W)`. A final refunded
  round, if any, gives M's payment back.
- M gets the whole pot: `pot − held_back` straight away (or to collect, if the transfer fails),
  and `held_back` as collateral, which is only ever used to cover M's own missed payments (there
  are none) and is collectable when the circle completes.

So M receives at least what M paid in. The same argument applies to any member who is never
removed, with payments covered from their own collateral counted as paid.

**Accounting rule:** after every call, the contract's token balance covers the sum, across all
circles, of collateral, payments made this round and amounts waiting to be collected. Money leaves
only through `leave` (own collateral back), a payout in `settle`, and `claim`.

## How it is tested

All in [`contracts/circle/src/test/`](../contracts/circle/src/test), running the real contract in the
Soroban test environment with network resource limits enforced and a real Stellar Asset Contract
as the token.

**Guarantee test** (`guarantee.rs`): random circles with random sizes (2 to 20), contributions,
collateral, round lengths, payout orders and member behaviour (reliable, flaky with a random chance
of paying each round, or quitting from a random round), random settlement timing (early, on time,
more than a round late), extra collateral added mid-circle, and recipients whose trustline is
frozen so payouts fail. After **every** call it checks the accounting rule. At the end, after all
claims, it checks that:

- every member who paid every round received at least what they paid in;
- every member who was never removed did too;
- a removed member never lost more than they put in;
- no money was created or destroyed.

It also checks that every path (cover, removal, held-back pot, refund, failed payout, early and
late settlement) was actually exercised.

By default it runs 2,000 circles in 8 parallel shards (`cargo test`). A larger run is recorded below.

| Run | Circles | Rounds | Members | Covered payments | Removals | Rounds with money held back | Refunded rounds | Failed payouts | Members who paid every round | Result |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `GUARANTEE_CIRCLES=2500 GUARANTEE_SEED=20261222 cargo test guarantee`, 22 Dec 2026 | 20,000 | 143,874 | 163,074 | 155,898 | 20,019 | 68,599 | 819 | 9,699 | 103,794 | 8 of 8 shards passed, 1,180 s |

**Named cases** (`settlement.rs`, `forming.rs`): first recipient stops paying; member removed before
their turn; several members removed; the round's recipient is the one who did not pay (with and
without collateral); only two members left; last person in line removed, leaving no recipient
(refund); recipient without a trustline (payout stored, collected later); everyone pays early;
settlement called twice; joining with a wrong secret; order changed after confirmation; terms hash
test vector shared with the SDK; and more.

**On testnet:** the demo circle (see the [README](../README.md)) and the scheduled four-wallet test
(`scripts/src/e2e-testnet.ts`) check the same property with real transactions.

## Limits of the guarantee

- **Someone has to settle.** After a deadline, a round waits until someone calls `settle`. Anyone
  can, the app offers a button, and the keeper does it every 15 minutes, but the contract cannot
  act by itself. Until then money stays safely in the contract.
- **It is about amounts, not value.** You get back at least the number of tokens you put in. There
  is no interest, and the value of USDC can change.
- **A member removed before their turn loses what they paid in**, plus the collateral used to
  cover the round they missed. The app shows this maximum before anyone confirms.
- **Early recipients wait for part of their pot.** Without collateral, most of an early pot is held
  until the end. This is the price of the guarantee, and the app shows it before anyone agrees.
- **A failed payout must be collected.** If a payout cannot be delivered (for example, no
  trustline), it waits in the contract until the member collects it.
- **The token must behave honestly.** The contract accepts any token address at creation. The
  guarantee assumes a standard Stellar Asset Contract such as testnet USDC. The app creates only
  USDC circles and refuses to act on circles with any other token.
- **Unaudited, testnet only.** The reasoning and tests above are not an audit.
