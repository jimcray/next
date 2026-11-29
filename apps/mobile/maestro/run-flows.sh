#!/usr/bin/env bash
# Runs every flow against a fresh scripts/mobile-ui-host.ts, on the one booted device or emulator.
#   apps/mobile/maestro/run-flows.sh <address the device reaches this machine at> <output dir>
# An Android emulator reaches its host at 10.0.2.2; an iOS simulator shares the host's network.
set -euo pipefail

device_host=$1
out=$(mkdir -p "$2" && cd "$2" && pwd)
repo=$(cd "$(dirname "$0")/../../.." && pwd)
flows="$repo/apps/mobile/maestro"

host_pid=
trap '[ -z "$host_pid" ] || kill "$host_pid" 2>/dev/null || true' EXIT

# A fresh pairing code each time: the app spends one when it pairs.
start_host() {
  if [ -n "$host_pid" ]; then
    kill "$host_pid" 2>/dev/null || true
    wait "$host_pid" 2>/dev/null || true
  fi
  rm -f "$out/host.json"
  node "$repo/scripts/mobile-ui-host.ts" start --bind 0.0.0.0 --device-host "$device_host" \
    --base-dir "$out/host" >"$out/host.json" &
  host_pid=$!
  for _ in $(seq 1 240); do
    [ -s "$out/host.json" ] && break
    if ! kill -0 "$host_pid" 2>/dev/null; then
      cat "$out/host/server.log" >&2 || true
      exit 1
    fi
    sleep 1
  done
  host_env=(
    -e "HOST=$(field host)"
    -e "CODE=$(field code)"
    -e "ENVIRONMENT_ID=$(field environmentId)"
    -e "ENVIRONMENT_NAME=$(field environmentName)"
  )
}
field() { node -p "JSON.parse(require('fs').readFileSync(process.argv[1], 'utf8')).$1" "$out/host.json"; }

# adb on a CI emulator sometimes drops the device for a second, and Maestro fails the step it was
# on without reconnecting (mobile-dev-inc/maestro#3720). Such a failure, and only such a one,
# runs the flow again in a new Maestro once the device is back.
#   flow <name> <command to run before a retry> <file> [host]: "host" passes the host's -e values.
lost_device="device offline|device '[^']*' not found|DeviceServerDiedException"
flow() {
  local name=$1 before=$2 file=$3 uses_host=${4:-}
  for attempt in 1 2 3; do
    local dir="$out/maestro/$name-$attempt"
    [ "$attempt" = 1 ] || "$before"
    local env=()
    [ -z "$uses_host" ] || env=("${host_env[@]}")
    if maestro test --test-output-dir "$dir" ${env[@]+"${env[@]}"} "$file" 2>&1 | tee "$dir.log"; then
      return 0
    fi
    if ! grep -rqE "$lost_device" "$dir.log" "$dir" 2>/dev/null || [ "$attempt" = 3 ]; then
      return 1
    fi
    echo "adb lost the device during $name; running it again." >&2
    adb wait-for-device shell 'while [ "$(getprop sys.boot_completed)" != 1 ]; do sleep 1; done'
  done
}
nothing() { :; }

start_host
# takeScreenshot writes beside the working directory.
mkdir -p "$out/screenshots" "$out/maestro"
cd "$out/screenshots"
flow pair-and-engine start_host "$flows/pair-and-engine.yaml" host
node "$repo/scripts/mobile-ui-host.ts" revoke-all --base-dir "$out/host"
flow pair-revoked nothing "$flows/pair-revoked.yaml" host
flow pair-loopback nothing "$flows/pair-loopback.yaml"
