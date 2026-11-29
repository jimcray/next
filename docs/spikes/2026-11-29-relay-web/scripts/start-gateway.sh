#!/usr/bin/env bash
# Build and run a throwaway Computing Gateway on 127.0.0.1 (SQLite in <state-dir>).
# Usage: start-gateway.sh <gateway-checkout> <state-dir> <port> [cert key]
# With cert and key, it is served over HTTPS by tls-proxy.mjs on <port>, the gateway itself
# on <port>+1000 (loopback only). The provider upstream points at a closed loopback port, so no
# model is ever called.
set -euo pipefail
checkout=$(realpath "$1")
state_dir=$(realpath -m "$2")
port=$3
mkdir -p "$state_dir"
(cd "$checkout" && go build -o "$state_dir/tokenhub" ./cmd/tokenhub)
listen_port=$port
[ $# -ge 5 ] && listen_port=$((port + 1000))
# A per-run secret, only so setup can encrypt provider keys; the database is thrown away.
[ -f "$state_dir/secret" ] || head -c 32 /dev/urandom | base64 >"$state_dir/secret"
export TOKENHUB_DB="$state_dir/hub.db"
export TOKENHUB_LISTEN="127.0.0.1:$listen_port"
export TOKENHUB_SECRET="$(cat "$state_dir/secret")"
export TOKENHUB_UPSTREAM_URL="http://127.0.0.1:9"
if [ $# -ge 5 ]; then
  export TOKENHUB_BASE_URL="https://relay.test:$port"
  node "$(dirname "$0")/tls-proxy.mjs" "$port" "$listen_port" "$4" "$5" &
  proxy=$!
  trap 'kill $proxy' EXIT
fi
"$state_dir/tokenhub" serve
