## What this changes

## Why

## How it was tested

- [ ] `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings` and `cargo test` (if Rust changed)
- [ ] `pnpm lint`, `pnpm typecheck` and `pnpm test`
- [ ] `pnpm e2e` (if the app changed)

## Checklist

- [ ] Settlement changes keep the guarantee test passing and are explained in `docs/GUARANTEE.md`
- [ ] Docs describe only what works after this change
- [ ] New text is in both `messages/en.json` and `messages/fr.json`
- [ ] No secrets, keys or `.env` files are included
