#!/usr/bin/env bash
# Every phase adds its checks here; there is no second test entry point.
set -u
cd "$(dirname "$0")"
mkdir -p .test-logs
rm -f .test-logs/*.log

names=(typecheck lint vitest build)
cmds=(
  "npx tsc --noEmit"
  "npm run lint"
  "npx vitest run"
  "node build.mjs"
)

# Phase 3: live `lore serve` check. Runs only when lore, the library and the
# `mcp` extra are all present; otherwise it prints SKIP and passes.
LORE_LIBRARY="${LORE_LIBRARY:-/var/home/qyfs/Projects/lore-library}"
lore_integration() {
  if ! command -v lore > /dev/null 2>&1; then
    echo "SKIP lore-integration (no lore on PATH)"; return 0
  fi
  if [ ! -d "$LORE_LIBRARY/items" ]; then
    echo "SKIP lore-integration (no library at $LORE_LIBRARY)"; return 0
  fi
  if ZLIB_ROOT="$LORE_LIBRARY" lore serve < /dev/null 2>&1 | grep -q "No module named"; then
    echo "SKIP lore-integration (lore serve needs the mcp extra: pip install 'lore[mcp]' 'mcp<2')"; return 0
  fi
  LORE_INTEGRATION=1 ZLIB_ROOT="$LORE_LIBRARY" npx vitest run test/lore/client.integration.test.ts
}
names+=(lore-integration)
cmds+=("lore_integration")

# Phase 6: the `lore` CLI (`articles list`) needs only the library, not the
# `mcp` extra, so it runs in more places than the `lore serve` job above.
lore_cli() {
  if ! command -v lore > /dev/null 2>&1; then
    echo "SKIP lore-cli (no lore on PATH)"; return 0
  fi
  if [ ! -f "$LORE_LIBRARY/config.toml" ]; then
    echo "SKIP lore-cli (no library at $LORE_LIBRARY)"; return 0
  fi
  LORE_INTEGRATION=1 ZLIB_ROOT="$LORE_LIBRARY" \
    npx vitest run test/lore/client.integration.test.ts -t 'lore articles list'
}
names+=(lore-cli)
cmds+=("lore_cli")

pids=()
for i in "${!names[@]}"; do
  ( eval "${cmds[$i]}" ) > ".test-logs/${names[$i]}.log" 2>&1 &
  pids+=($!)
done

codes=()
for pid in "${pids[@]}"; do
  wait "$pid"
  codes+=($?)
done

# Checks that need out/ to exist run after the build job.
post_names=(build-output)
post_cmds=("npx vitest run --config vitest.post.config.ts")
for i in "${!post_names[@]}"; do
  ( eval "${post_cmds[$i]}" ) > ".test-logs/${post_names[$i]}.log" 2>&1
  codes+=($?)
  names+=("${post_names[$i]}")
done

failed=0
for i in "${!names[@]}"; do
  if [ "${codes[$i]}" -eq 0 ]; then
    echo "PASS  ${names[$i]}"
  else
    echo "FAIL  ${names[$i]}  (.test-logs/${names[$i]}.log)"
    failed=1
  fi
done

if [ "$failed" -ne 0 ]; then
  for i in "${!names[@]}"; do
    if [ "${codes[$i]}" -ne 0 ]; then
      echo "----- tail .test-logs/${names[$i]}.log"
      tail -n 30 ".test-logs/${names[$i]}.log"
    fi
  done
fi

exit "$failed"
