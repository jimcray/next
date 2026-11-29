#!/usr/bin/env bash
# Mint a pairing link on the throwaway host (lnext pair) and print the hosted app's /pair link
# for it, keeping the link's fragment (one-time code and relay route).
# Usage: hosted-relay-link.sh <host-state-dir> <hosted-origin> <direct-host-url>
# <direct-host-url> is the address the link names for direct pairing; give one the browser cannot
# reach (for example a *.test name the resolver rules send nowhere) to force the relay path.
set -euo pipefail
here=$(dirname "$0")
link=$("$here/host-cli.sh" "$1" pair | sed -n 's/^Pairing URL: //p')
fragment=${link#*#}
node -e '
const [hosted, host, fragment] = process.argv.slice(1);
const url = new URL("/pair", hosted);
url.searchParams.set("host", host);
url.searchParams.set("label", "Relay host");
url.hash = fragment;
console.log(url.toString());
' "$2" "$3" "$fragment"
