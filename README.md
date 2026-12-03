# ui-recipes

自分のReactアプリ群で共有する、OSSを組み合わせたUIのレシピ集です。汎用の処理は自作せずにOSSを使い、このリポジトリでは「OSSをどう組み合わせるか」だけを管理します。

## 構成

| パス                                       | 内容                                                                                                                                    |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `recipes/<レシピ名>/`                      | レシピ。スロット（`src/slots/`）、既定のアダプタ（`src/adapters/`）、プリセット（`src/presets/`）、動作確認用の最小アプリ（`example/`） |
| `docs/adr/`                                | OSSの採用・不採用の判断（ADR）                                                                                                          |
| `docs/oss-evaluations/<スロット名>/`       | OSS評価の記録。ADRの根拠                                                                                                                |
| `evaluations/<スロット名>/<候補名>/`       | OSS評価の試作。PRのCI（`oss-eval.yml`）で検証し、ADRが決まったら削除する                                                                |
| `docs/features/ui-recipes-requirements.md` | 要件定義                                                                                                                                |
| `.agent/agents/`                           | AIエージェントの本文（OSS評価エージェント）                                                                                             |
| `AGENTS.md`                                | AIエージェント向けの入口                                                                                                                |
| `CONTEXT.md`                               | 用語集                                                                                                                                  |

## アプリでの使い方

1. アプリにsubmoduleとして取り込みます。

   ```powershell
   git submodule add https://github.com/xzyozi/ui-recipes.git vendor/ui-recipes
   ```

2. エージェントに「`vendor/ui-recipes/recipes/<レシピ名>` をこのアプリに取り込んで」と指示します。手順は `AGENTS.md` にあります。
3. 取り込みの記録は、アプリ側で管理します。

OSSはsubmoduleにせず、アプリで `pnpm add` してnpmレジストリからインストールします。

## 開発環境

- パッケージマネージャーはpnpmを使い、`minimumReleaseAge` によるcooldownを効かせます。
- lintとformatはBiome、ビルドはVite、テストはVitestを使います。
- 対応するNode.js、React、ブラウザの範囲は未決です（要件定義の8章）。

## 文書の検証

```powershell
python .github/scripts/validate_docs.py docs README.md
node .github/scripts/validateMermaidMarkdown.mjs --all
```

## テンプレートの取り込み元

`docs/`、`.github/`、`CONTEXT.md`、`.gitattributes`、`.gitignore` は、[DEFAULT_PROJECT](https://github.com/xzyozi/DEFAULT_PROJECT) の main（コミット `abe5e94`、2026-11-27）から取り込みました。Python専用のファイルとCIは取り込んでいません。
