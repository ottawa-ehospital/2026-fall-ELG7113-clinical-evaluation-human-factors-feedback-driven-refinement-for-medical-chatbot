#!/bin/bash
set -u

EVAL_DEMO_MODE="${1:-start}"
if [ "$#" -gt 0 ]; then shift; fi
EVAL_DEMO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
EVAL_DEMO_NODE=""
EVAL_DEMO_ARCH="$(uname -m)"

fail() {
  printf '\nEval-Demo: %s\n' "$1" >&2
  printf 'Read MAC-START-HERE.md in the project folder.\n' >&2
  if [ -t 0 ]; then read -r -p 'Press Return to close this window. ' _; fi
  exit 1
}

case "$EVAL_DEMO_ARCH" in
  arm64|aarch64) EVAL_DEMO_ARCH=arm64 ;;
  x86_64|amd64) EVAL_DEMO_ARCH=x64 ;;
  *) fail "Unsupported architecture: $EVAL_DEMO_ARCH" ;;
esac

use_node() {
  if [ -f "$1" ]; then
    if [ ! -x "$1" ]; then chmod u+x "$1" 2>/dev/null || return 1; fi
    if "$1" -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)' >/dev/null 2>&1; then
      EVAL_DEMO_NODE="$1"
      return 0
    fi
  fi
  return 1
}

use_node "$EVAL_DEMO_ROOT/runtime/macos-$EVAL_DEMO_ARCH/bin/node" || true
if [ -z "$EVAL_DEMO_NODE" ]; then
  for EVAL_DEMO_CANDIDATE in "$(command -v node 2>/dev/null || true)" /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -n "$EVAL_DEMO_CANDIDATE" ] && use_node "$EVAL_DEMO_CANDIDATE"; then break; fi
  done
fi
if [ -z "$EVAL_DEMO_NODE" ]; then
  fail 'A working Node.js 22 or newer is required. The bundled Node.js 24 requires macOS 13.5 or newer. See https://nodejs.org/en/download'
fi

cd "$EVAL_DEMO_ROOT" || fail 'Project folder could not be opened.'
printf 'Eval-Demo | macOS %s\n' "$EVAL_DEMO_ARCH"
case "$EVAL_DEMO_MODE" in
  start) "$EVAL_DEMO_NODE" scripts/launch.mjs "$@" || fail 'The local app did not start. Check reports/local-server.log.' ;;
  stop) "$EVAL_DEMO_NODE" scripts/launch.mjs --stop "$@" || fail 'The local app could not be stopped.' ;;
  *) fail "Unknown mode: $EVAL_DEMO_MODE" ;;
esac
