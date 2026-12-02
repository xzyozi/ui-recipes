# AGENTS.md

AIエージェント向けの入口です。詳しい内容は各参照先に置き、ここには重複して書きません。

## 作業開始時

1. `README.md` で目的と構成を確認する。
2. 用語は `CONTEXT.md` に従う。
3. 要件は `docs/features/ui-recipes-requirements.md` を正本とする。
4. 文書を作成・更新するときは `docs/README.md`（ドキュメントガバナンス）に従う。

## OSSの評価

- OSSの評価は `vendor/reusable-assets/.agent/agents/oss-evaluator.md` に従う。
- 評価の記録は `docs/oss-evaluations/<スロット名>/YYYYMMDD-<候補名>.md`、採否の判断は `docs/adr/` に置く。
- 評価用のworktreeの外で、OSSをインストールしない。

## レシピをアプリに取り込む手順

アプリ側のリポジトリで、`vendor/ui-recipes/recipes/<レシピ名>/` を取り込むときに使う。

1. `recipes/<レシピ名>/README.md` を読み、使うOSSとバージョンを確認する。
2. アプリで、READMEに書かれたOSSを `pnpm add` する。cooldownの設定を外さない。
3. `recipes/<レシピ名>/src/` をアプリの `src/` にコピーし、アプリに合わせて調整する。
4. コピーした各ファイルの先頭に、取り込み元を示すコメントを付ける。

   ```ts
   // from ui-recipes/recipes/<レシピ名>@<commit>
   ```

5. どのレシピを取り込んだかは、アプリ側で記録する。ui-recipes には記録しない。

## 禁止事項

- このリポジトリから、利用側アプリのパス、設定、環境変数を参照しない。
- 認証情報や社内固有の接続先を置かない。
- `main` と `develop` に直接コミットしない。ブランチ運用は `docs/setup/git_flow_and_branch_policy.md` に従う。
