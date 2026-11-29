#!/usr/bin/env bash
# Start a LibraOS Next server from source on 127.0.0.1 with throwaway state.
# Usage: start-host.sh <state-dir> <port>
# HOME and the base dir both live under <state-dir>; AGENTD_*/LIBRAOS_* are dropped so the
# server finds no engine and touches no real ledger, ~/.t3 or ~/.agentd-desktop.
set -euo pipefail
state_dir=$(realpath -m "$1")
port=$2
repo=$(cd "$(dirname "$0")/../../../.." && pwd)
mkdir -p "$state_dir/home" "$state_dir/base/userdata" "$state_dir/project" "$state_dir/tmp-$port"

# Register the free Replay agent (dev servers seed it; a production-mode server does not).
settings="$state_dir/base/userdata/settings.json"
if [ ! -f "$settings" ]; then
  cat >"$settings" <<JSON
{
  "providerInstances": {
    "devReplay": {
      "displayName": "Replay (dev)",
      "driver": "acpRegistry",
      "config": {
        "source": "local",
        "commandPath": "$(command -v node)",
        "commandArgs": ["$repo/apps/server/scripts/dev-replay-agent.ts"]
      }
    }
  }
}
JSON
fi

[ -d "$state_dir/project/.git" ] || git -C "$state_dir/project" init -q -b main
cd "$state_dir/project"
exec env -i \
  PATH="$(dirname "$(command -v node)"):/usr/bin:/bin" \
  HOME="$state_dir/home" \
  TMPDIR="$state_dir/tmp-$port" \
  ${EXTRA_ENV:-} \
  node "$repo/apps/server/src/bin.ts" serve \
  --base-dir "$state_dir/base" --host 127.0.0.1 --port "$port" \
  "$state_dir/project"
