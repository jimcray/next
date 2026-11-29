#!/usr/bin/env bash
# Run an lnext CLI command against the throwaway host started by start-host.sh.
# Usage: host-cli.sh <state-dir> <lnext args...>  (EXTRA_ENV="K=V ..." adds variables, as in start-host.sh)
set -euo pipefail
state_dir=$(realpath -m "$1"); shift
repo=$(cd "$(dirname "$0")/../../../.." && pwd)
exec env -i PATH="$(dirname "$(command -v node)"):/usr/bin:/bin" HOME="$state_dir/home" ${EXTRA_ENV:-} \
  node "$repo/apps/server/src/bin.ts" "$@" --base-dir "$state_dir/base"
