#!/usr/bin/env bash
# OSS評価の前提を確認する。エージェントの手順 3.1（.agent/agents/oss-evaluator.md）と同じ項目に、
# CI（.github/workflows/oss-eval.yml）と同じ版かどうかを加えたもの。
# すべて満たせば終了コード 0、1つでも満たさなければ 1。
set -u

NODE_MIN_MAJOR=22 # Vite 8 の下限（20.19 以上または 22.12 以上）を満たす LTS
PNPM_MAJOR=12
PNPM_MIN_RELEASE_AGE_MINUTES=4320
NPM_MIN_RELEASE_AGE_DAYS=3

failed=0

# report <項目> <結果コード 0|1> <値>
report() {
  if [ "$2" -eq 0 ]; then
    printf 'OK  %-28s %s\n' "$1" "$3"
  else
    printf 'NG  %-28s %s\n' "$1" "$3"
    failed=1
  fi
}

major_of() {
  local v="${1#v}"
  echo "${v%%.*}"
}

if node_v="$(node --version 2>/dev/null)"; then
  [ "$(major_of "$node_v")" -ge "$NODE_MIN_MAJOR" ]
  report "node (${NODE_MIN_MAJOR} 以上)" $? "$node_v"
else
  report "node (${NODE_MIN_MAJOR} 以上)" 1 "なし"
fi

if pnpm_v="$(pnpm --version 2>/dev/null)"; then
  [ "$(major_of "$pnpm_v")" -eq "$PNPM_MAJOR" ]
  report "pnpm (${PNPM_MAJOR}.x)" $? "$pnpm_v"
  age="$(pnpm config get minimumReleaseAge 2>/dev/null || true)"
  if [[ "$age" =~ ^[0-9]+$ ]] && [ "$age" -ge "$PNPM_MIN_RELEASE_AGE_MINUTES" ]; then
    report "pnpm minimumReleaseAge" 0 "$age"
  else
    report "pnpm minimumReleaseAge" 1 "${age:-なし}（${PNPM_MIN_RELEASE_AGE_MINUTES} 以上が必要）"
  fi
else
  report "pnpm (${PNPM_MAJOR}.x)" 1 "なし"
  report "pnpm minimumReleaseAge" 1 "pnpm がないため確認できない"
fi

npm_age="$(npm config get min-release-age 2>/dev/null || true)"
if [[ "$npm_age" =~ ^[0-9]+$ ]] && [ "$npm_age" -ge "$NPM_MIN_RELEASE_AGE_DAYS" ]; then
  report "npm min-release-age" 0 "${npm_age} 日"
else
  report "npm min-release-age" 1 "${npm_age:-なし}（${NPM_MIN_RELEASE_AGE_DAYS} 以上が必要）"
fi

if git worktree list >/dev/null 2>&1; then
  report "git worktree" 0 "$(git --version)"
else
  report "git worktree" 1 "使えない"
fi

if py_v="$(python3 --version 2>/dev/null)" && python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)'; then
  report "python3 (3.12 以上)" 0 "$py_v"
else
  report "python3 (3.12 以上)" 1 "${py_v:-なし}"
fi

if timeout 20 node -e "fetch('https://registry.npmjs.org/diff').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" 2>/dev/null; then
  report "npm レジストリ (Node)" 0 "接続できる"
else
  report "npm レジストリ (Node)" 1 "接続できない"
fi

exit "$failed"
