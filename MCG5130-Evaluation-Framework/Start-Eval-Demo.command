#!/bin/bash
EVAL_DEMO_ROOT="$(cd "$(dirname "$0")" && pwd)"
exec /bin/bash "$EVAL_DEMO_ROOT/scripts/mac-launch.sh" start "$@"
