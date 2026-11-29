#!/usr/bin/env bash
# Mint a pairing link on the throwaway host and hand it to relay-latency.ts on stdin, so the link
# (which carries a relay device token) is never printed or put on a command line.
# Usage: remote-device.sh <host-state-dir> <direct-host-url> <cert.pem> [samples]
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
env_extra="SPIKE_TRUST_CERT=$(realpath "$3") NODE_OPTIONS=--import=$here/trust-cert.mjs"
EXTRA_ENV="$env_extra" "$here/host-cli.sh" "$1" pair | sed -n 's/^Pairing URL: //p' |
  env $env_extra node "$here/relay-latency.ts" "$2" "${4:-10}"
