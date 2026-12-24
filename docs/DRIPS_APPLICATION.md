# Drips Wave application

The application form has no description box, so the repository is the pitch. This file holds what
the form asks for. Submit this repository on its own.

Apply once, when every line of the definition of done in the README is true: a rejected repository
uses a slot and cannot be submitted again, only appealed.

## Planned issues

CircleSave is a working, testnet-deployed savings-circle app whose contract guarantees that a member
who makes every payment gets back at least what they paid in. Wave work will extend it in four
areas, each issue sized for one week. **Reach:** reviewed Yoruba, Hausa and Igbo translations
(issue 03) and Swahili (04), so the app speaks the languages of the groups that already save this
way, plus a Telegram reminder bot for group chats (05). **Flexibility for real groups:** swapping
turns by mutual agreement (01), bidding for an early turn with the discount shared (02), replacing
a member before their turn (06) and a non-rotating target-savings mode (12), each with the
guarantee re-proved and tested. **Easier, lighter use:** passkey smart-wallet sign-in (07), an
offline-friendly circle page (09), local-currency display with source and time (10), templates
(15), a printable agreement (08), CSV export (16) and a low-bandwidth audit (18). **Safety
engineering:** a coverage-guided fuzz target for settlement (17), a resource-cost regression check
in CI (14), a screen-reader review (13) and verifiable payment-streak badges (11). A nineteenth issue,
measured on testnet, cuts storage rent by keeping data alive a week at a time (19). The first
issues to open are 19, 03, 14 and 17. Full text of all 19 is in [`docs/issues/`](issues).

## Previous participation

_To be completed by the maintainer._

## Supporting links (up to 10)

1. Contract on the testnet explorer:
   https://stellar.expert/explorer/testnet/contract/CCEOHPKIYI3CEIH2DOZXRGKZF5SAHKU5YFKDVNQIAZU7PQDGAPYZEN4O
2. First transaction of the demo circle (create):
   https://stellar.expert/explorer/testnet/tx/aab4b21f7cef728af5c0d7eb935b4a9ab5ddf89b96b92ee2ed34a6a0b29a4c6a
3. Live app, demo page: https://circlesave-hazel.vercel.app/demo
4. Live app, demo circle page: https://circlesave-hazel.vercel.app/circle/1
5. Repository README: https://github.com/Stellar-circlewaveorg/circlesave#readme
6. The rule, the argument and the 20,000-circle test run: https://github.com/Stellar-circlewaveorg/circlesave/blob/main/docs/GUARANTEE.md
7. Architecture: https://github.com/Stellar-circlewaveorg/circlesave/blob/main/docs/ARCHITECTURE.md
8. Measured resource use of the largest circle: https://github.com/Stellar-circlewaveorg/circlesave/blob/main/docs/LIMITS.md
9. CI runs on the main branch: https://github.com/Stellar-circlewaveorg/circlesave/actions/workflows/ci.yml?query=branch%3Amain
10. Keeper workflow runs (settling real testnet rounds): https://github.com/Stellar-circlewaveorg/circlesave/actions/workflows/keeper.yml
