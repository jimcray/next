#!/usr/bin/env bash
# Mint a pairing link on the throwaway host (lnext pair) and print the hosted app's /pair link
# for it, keeping the link's fragment (one-time code and relay route).
# Usage: hosted-relay-link.sh <host-state-dir> <hosted-origin> <direct-host-url>
# <direct-host-url> is the address the link names for direct pairing; give one the browser cannot
# reach (for example a *.test name the resolver rules send nowhere) to force the relay path.
# NO_RELAY=1 drops the relay route (relay, host, hk, dt) from the fragment: a direct-only link.
set -euo pipefail
here=$(dirname "$0")
link=$("$here/host-cli.sh" "$1" pair | sed -n 's/^Pairing URL: //p')
fragment=${link#*#}
# The fragment goes on stdin, not argv: it carries the one-time code and a relay device token.
printf '%s' "$fragment" | node -e '
const [hosted, host] = process.argv.slice(1);
const fragment = require("node:fs").readFileSync(0, "utf8");
const url = new URL("/pair", hosted);
url.searchParams.set("host", host);
url.searchParams.set("label", "Relay host");
const params = new URLSearchParams(fragment);
if (process.env.NO_RELAY === "1") for (const key of ["relay", "host", "hk", "dt"]) params.delete(key);
url.hash = params.toString();
console.log(url.toString());
' "$2" "$3"
