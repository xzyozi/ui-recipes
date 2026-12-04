#!/usr/bin/env bash
# Codespaces の作成後に1回だけ実行する。OSS評価に必要な pnpm と cooldown を整える。
# 前提の確認は .devcontainer/check-env.sh（エージェントの手順 3.1 と同じ項目）。
#
# Node.js（LTS）と Python（3.12）は devcontainer.json の features で入れる。
# pnpm は feature に任せず、cooldown を効かせた npm で入れる。
set -euo pipefail

PNPM_RANGE="12" # .github/workflows/oss-eval.yml の pnpm と同じメジャー
NPM_MIN_RELEASE_AGE_DAYS=3
PNPM_MIN_RELEASE_AGE_MINUTES=4320
NPM_MIN_VERSION="11.10.0" # min-release-age に対応する最小の npm

# version_ge <版> <基準> : 版が基準以上なら 0
version_ge() {
  [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n1)" = "$2" ]
}

npm_version="$(npm --version)"
if ! version_ge "$npm_version" "$NPM_MIN_VERSION"; then
  echo "npm ${npm_version} は min-release-age に未対応です（${NPM_MIN_VERSION} 以上が必要）。cooldown を効かせられないため、pnpm を入れずに中止します。" >&2
  exit 1
fi

# npm の cooldown。公開から3日未満のバージョンは入れない。
npm config set min-release-age "$NPM_MIN_RELEASE_AGE_DAYS"

# pnpm（公開から3日以上たった 12.x の最新）。
npm install -g "pnpm@${PNPM_RANGE}" --no-audit --no-fund

# pnpm の cooldown（グローバル設定）。リポジトリ側は試作ごとの pnpm-workspace.yaml でも指定する。
pnpm config set --global minimumReleaseAge "$PNPM_MIN_RELEASE_AGE_MINUTES"

echo
echo "== 環境の確認 =="
# 確認の失敗でコンテナの作成を止めない。結果は上の出力で確認する。
bash .devcontainer/check-env.sh || echo "満たしていない項目があります。上の NG を確認してください。"
