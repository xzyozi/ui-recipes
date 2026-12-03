# OSS評価の記録

OSS評価エージェントが作成する評価の記録を、スロットごとに置きます。

```text
docs/oss-evaluations/<スロット名>/YYYYMMDD-<候補名>.md
```

- 記録は `TEMPLATE/TEMPLATE_OSS評価.md` をコピーして作ります。手順は `.agent/agents/oss-evaluator.md` に従います。
- 記録の根拠になる試作は `evaluations/<スロット名>/<候補名>/` に置き、PRのCIで検証します（`evaluations/README.md`）。
- 記録には、足切りの条件（G-1〜G-5）の結果と根拠、比較の項目（S-1〜S-5）の結果を書きます。
- 採否の判断は `docs/adr/` にADRとして書き、この記録へリンクします。
- 同じ候補を再評価するときは、前回の記録を残したまま新しい記録を追加します。

選定基準と手順は、要件定義（`docs/features/ui-recipes-requirements.md` の5章）を正本とします。
