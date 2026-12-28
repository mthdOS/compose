#!/bin/sh
# browser.sh setup          Prepares the machine, and downloads Playwright's image at the same time.
# browser.sh test <browser> Runs the browser tests in that image: chromium, firefox or webkit.
set -eu
cd "$(dirname "$0")/.."

version=$(bun -p 'require("./packages/ui/package.json").devDependencies.playwright')
image="mcr.microsoft.com/playwright:v$version-noble"

if [ "$1" = setup ]; then
  docker pull --quiet "$image" &
  pull=$!
  .tangled/setup.sh --icons
  wait "$pull"
  exit
fi

docker run --rm --ipc=host --user "$(id -u):$(id -g)" --env HOME=/tmp --env CI=true \
  --volume "$PWD:$PWD" --workdir "$PWD/packages/ui" "$image" \
  node_modules/.bin/vp test run --config browser.config.ts --project "$2"
