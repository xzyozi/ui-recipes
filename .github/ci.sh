#!/usr/bin/env bash
# ui-recipes の CI 契約。.github/workflows/ci.yml から呼ばれる。
#
# ここでは、ほかのワークフローが検査しない部分だけを扱う。
#   - 文書: validate-docs.yml、validate-mermaid.yml
#   - TypeScript（レシピ）: ci-typescript.yml
#   - OSS評価の試作: oss-eval.yml
#   - ワークフローの構文、改行コード: repo-hygiene.yml
set -euo pipefail

cd "$(dirname "$0")/.."

echo "== CI用スクリプトの構文 =="
python3 -m py_compile .github/scripts/validate_docs.py
for script in .github/scripts/*.mjs; do
  node --check "$script"
done

echo "== Codespaces の設定 =="
python3 -c 'import json; json.load(open(".devcontainer/devcontainer.json", encoding="utf-8"))'
for script in .devcontainer/*.sh; do
  bash -n "$script"
done

echo "== ossEvalCheck.mjs のテスト =="
node --test .github/scripts/ossEvalCheck.test.mjs
