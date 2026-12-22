# Circle templates for weekly and monthly groups

**Suggested complexity:** Medium

## Context

Most groups follow a few common patterns (weekly market group, monthly salary group). Starting from a template is quicker and avoids mistakes.

## Current behaviour

`/create` asks for amount, size and frequency from scratch every time.

## What done looks like

- [ ] Templates on `/create`: for example weekly with 10 people, monthly with 12 people, and the last settings used on this device.
- [ ] Choosing a template fills the form; everything stays editable and the schedule preview updates.
- [ ] Templates live in a small typed list, translated in every language.

## Files to look at

- `apps/web/app/create/page.tsx`
- `apps/web/lib/config.ts` (FREQUENCIES)
- `apps/web/messages/`

## How to test

Playwright test choosing a template and checking the preview; translation parity test.

## Before you start

Read [docs/GUARANTEE.md](../GUARANTEE.md). Any change to settlement must keep the guarantee test
passing: a member who makes every payment always receives at least as much as they paid in.
