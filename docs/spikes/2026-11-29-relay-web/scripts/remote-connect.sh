#!/usr/bin/env bash
# Connect the throwaway host to a remote relay with a host token read from a file.
# Usage: remote-connect.sh <host-state-dir> <relay-url> <token-file> <cert.pem>
# The token goes only into the CLI's argv and the host's own relay config under <host-state-dir>;
# it is never echoed. <cert.pem> is trusted by the CLI process alone (see trust-cert.mjs).
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
state_dir=$1 relay=$2 token_file=$3 cert=$(realpath "$4")
EXTRA_ENV="SPIKE_TRUST_CERT=$cert NODE_OPTIONS=--import=$here/trust-cert.mjs" \
  "$here/host-cli.sh" "$state_dir" relay connect "$relay" --token "$(cat "$token_file")" |
  sed -E 's/(cgr[hd]-)[A-Za-z0-9_-]+/\1…/g'
