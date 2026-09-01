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
