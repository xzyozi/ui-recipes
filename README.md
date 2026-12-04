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
| `.devcontainer/`                           | Codespaces の設定。OSS評価の実行環境（Node.js、pnpm、cooldown）                                                                         |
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

## OSS評価の実行環境（Codespaces）

OSS評価は、Node.js と pnpm がある環境で実行します。`.devcontainer/` に Codespaces の設定があります。

1. GitHub の ui-recipes で、`develop` から Codespace を作ります。
2. 作成後に `.devcontainer/post-create.sh` が自動で実行されます。内容は、pnpm 12 の導入、npm と pnpm の cooldown の設定、`.devcontainer/check-env.sh` による確認です。
3. 後から確かめ直すときは、`bash .devcontainer/check-env.sh` を実行します。すべて `OK` なら、エージェントに評価を指示できます。

| 入れるもの | 版                                | 方法                                             |
| ---------- | --------------------------------- | ------------------------------------------------ |
| Node.js    | LTS                               | devcontainer の feature                          |
| Python     | 3.12                              | devcontainer の feature（`validate_docs.py` 用） |
| pnpm       | 12.x（公開から3日以上たった最新） | `post-create.sh`（`npm install -g`）             |

cooldown は、npm が `min-release-age` を3日、pnpm が `minimumReleaseAge` を `4320`（分）にします。pnpm は、グローバル設定のほかに、試作ごとの `pnpm-workspace.yaml` でも指定します。

## CI

| ワークフロー                                | 内容                                                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`                                    | CI契約 `.github/ci.sh` を実行する。CI用スクリプトの構文と、`ossEvalCheck.mjs` のテスト                                                       |
| `repo-hygiene.yml`                          | actionlint によるワークフローの検査と、改行コード（LF）の検査                                                                                |
| `validate-docs.yml`、`validate-mermaid.yml` | 文書の検証                                                                                                                                   |
| `ci-typescript.yml`                         | レシピの lint、型検査、テスト、ビルド。ルートに `package.json` ができるまでは何もしない。`package.json` がある場合は `pnpm-lock.yaml` も必須 |
| `oss-eval.yml`                              | OSS評価の試作（`evaluations/`）の検証                                                                                                        |

GitHub Actions の更新は、Dependabot（`.github/dependabot.yml`、cooldown 3日）がPRにします。

## テンプレートの取り込み元

`docs/`、`.github/`、`CONTEXT.md`、`.gitattributes`、`.gitignore` は、[DEFAULT_PROJECT](https://github.com/xzyozi/DEFAULT_PROJECT) の main（コミット `abe5e94`、2026-11-27）から取り込みました。その後、main のコミット `f0689fc` までの、CI と文書検証の更新を反映しています。Python専用のファイルとCIは取り込んでいません。
