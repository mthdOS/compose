#!/bin/sh
# Prepares a CI machine: installs the packages, and with --icons also builds the icons. Both start from what the
# workflow's cache restored.
set -eu
cd "$(dirname "$0")/.."

# Inside node_modules, so that Bun links packages instead of copying them, and no check reads the cache.
export BUN_INSTALL_CACHE_DIR="$PWD/node_modules/.bun-cache"
bun install --frozen-lockfile

[ "${1:-}" = --icons ] || exit 0

source=$(git rev-parse HEAD:packages/symbols HEAD:packages/tsconfig HEAD:bun.lock)
# The build empties dist/ first, so this file never outlives the build it describes.
built=packages/symbols/dist/.built-from

if [ -d packages/symbols/src ] && [ "$(cat "$built" 2>/dev/null)" = "$source" ]; then
  echo "The cached icons are up to date."
  exit
fi

bun run build:symbols
echo "$source" > "$built"
