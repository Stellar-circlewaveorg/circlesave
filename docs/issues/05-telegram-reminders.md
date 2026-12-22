# Telegram reminder bot

**Suggested complexity:** High

## Context

Many groups organise in Telegram or WhatsApp chats. A reminder in the group chat before a deadline, and a message when a round is settled, would mean fewer missed payments.

## Current behaviour

Members can download an `.ics` calendar file with two reminders per round. There is no chat integration.

## What done looks like

- [ ] A small bot in `packages/telegram-bot` (Node), deployable as a scheduled job like the keeper, with no database: it reads circles from the chain and stores chat subscriptions in a file or KV store documented in the README.
- [ ] `/watch <circle id>` in a chat subscribes it; the bot posts 24 hours and 1 hour before each deadline listing who has not paid (using short addresses, never real names unless members set them).
- [ ] Posts when a round is settled, using the same plain-language text as the circle timeline.
- [ ] No keys: the bot never signs transactions.
- [ ] Docs explain how to deploy it and what data it keeps.

## Files to look at

- `packages/keeper` (pattern for a scheduled job)
- `packages/sdk/src/schedule.ts` (upcomingDeadlines)
- `apps/web/components/circle/Timeline.tsx` (text of each event)

## How to test

Unit tests for message building with fixed circles. Run against the demo circle on testnet with a test Telegram chat.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
