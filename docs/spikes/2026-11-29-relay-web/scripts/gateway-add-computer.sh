#!/usr/bin/env bash
# Make a throwaway admin on the gateway started by start-gateway.sh, sign in, and add a computer
# on "My devices" through its API (POST /api/me/relay/hosts).
# Usage: gateway-add-computer.sh <state-dir> <gateway-url> <computer-name>
# Prints the API's JSON answer: the computer, its host token (shown once) and the connect command.
set -euo pipefail
state_dir=$(realpath -m "$1")
url=$2
name=$3
jar="$state_dir/cookies"
export TOKENHUB_DB="$state_dir/hub.db"
# The CLI derives the set-password link's base from the listen address.
export TOKENHUB_LISTEN="127.0.0.1:${url##*:}"
email="relay-test-$(date +%s)@example.test"
link=$("$state_dir/tokenhub" admin create -email "$email" -name "Relay test" | tail -n 1)
invite=${link##*#invite/}
password=$(head -c 18 /dev/urandom | base64)
curl -sS -k -o /dev/null -w 'accept invite: %{http_code}\n' -H 'content-type: application/json' \
  -d "{\"token\":\"$invite\",\"password\":\"$password\"}" "$url/api/invite/accept" >&2
curl -sS -k -o /dev/null -w 'login: %{http_code}\n' -c "$jar" -H 'content-type: application/json' \
  -d "{\"email\":\"$email\",\"password\":\"$password\"}" "$url/api/login" >&2
curl -sS -k -b "$jar" -H 'content-type: application/json' -d "{\"name\":\"$name\"}" \
  "$url/api/me/relay/hosts"
echo
