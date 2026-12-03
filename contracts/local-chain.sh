#!/usr/bin/env bash
# Start a local chain with Base's real B20 precompiles and deploy Helios to it.
# Needs base-anvil, base-forge and base-cast (https://github.com/base/base-anvil).
set -euo pipefail
cd "$(dirname "$0")"

ANVIL="${ANVIL_BIN:-base-anvil}"
FORGE="${FORGE_BIN:-base-forge}"
CAST="${CAST_BIN:-base-cast}"
PORT="${PORT:-8545}"
RPC="http://127.0.0.1:$PORT"

# Publicly known anvil development keys. Never use them on a real network.
DEPLOYER_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
DEPLOYER=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266
ACTIVATION_ADMIN_KEY=0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba
ACTIVATION_REGISTRY=0x8453000000000000000000000000000000000001

"$ANVIL" --base --port "$PORT" --block-time 2 --silent &
ANVIL_PID=$!
trap 'kill $ANVIL_PID 2>/dev/null || true' EXIT

until "$CAST" chain-id --rpc-url "$RPC" >/dev/null 2>&1; do sleep 0.3; done

# Switch on any B20 feature this node does not already enable at genesis.
for feature in base.b20_asset base.policy_registry; do
  id="$("$CAST" keccak "$feature")"
  if [ "$("$CAST" call "$ACTIVATION_REGISTRY" 'isActivated(bytes32)(bool)' "$id" --rpc-url "$RPC")" != "true" ]; then
    "$CAST" send "$ACTIVATION_REGISTRY" 'activate(bytes32)' "$id" \
      --private-key "$ACTIVATION_ADMIN_KEY" --rpc-url "$RPC" >/dev/null
  fi
done

FOUNDRY_PROFILE=live "$FORGE" script script/DeployTestnet.s.sol --rpc-url "$RPC" \
  --private-key "$DEPLOYER_KEY" --sender "$DEPLOYER" --broadcast --slow

node ../scripts/write-web-env.mjs deployments/31337.json "$RPC"
echo
echo "Local chain running at $RPC. Press Ctrl+C to stop."
wait $ANVIL_PID
