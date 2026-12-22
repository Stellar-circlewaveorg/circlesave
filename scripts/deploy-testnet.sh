#!/usr/bin/env bash
# Deploy CircleSave to testnet and run the demo circle, in one command.
#
#   scripts/deploy-testnet.sh            build, deploy a new contract, run the demo circle
#   scripts/deploy-testnet.sh --resume   continue the demo circle of the current deployment
#
# Testnet is reset from time to time; run this again afterwards. The demo
# circle has three one-hour rounds that keep their schedule, so it takes about
# three hours of real time. Keys are kept in .secrets/ (never committed).
set -euo pipefail
cd "$(dirname "$0")/.."

if [[ "${1:-}" != "--resume" ]]; then
  echo "==> Building the contract"
  stellar contract build
  echo "==> Building the SDK"
  pnpm --filter @circlesave/sdk build
  echo "==> Deploying"
  pnpm --filter @circlesave/scripts run deploy:contract
else
  pnpm --filter @circlesave/sdk build
fi

echo "==> Running the demo circle (about three hours; safe to stop and resume with --resume)"
pnpm --filter @circlesave/scripts run demo

echo "==> Smoke test"
pnpm --filter @circlesave/scripts run smoke
echo "==> Done. deployments/testnet.json is updated; commit it so the demo page shows this circle."
