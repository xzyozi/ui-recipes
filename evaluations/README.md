# evaluations

OSS評価の試作を置く場所です。PRのCI（`.github/workflows/oss-eval.yml`）が、ここにある試作をすべて検証します。

評価の記録は `docs/oss-evaluations/`、採否の判断は `docs/adr/` に置きます。ここに置くのは、記録の根拠になる試作のコードだけです。

## 構成

```text
evaluations/<スロット名>/<候補名>/
├─ package.json          # ossEval.candidate と、build・test のスクリプト
├─ pnpm-workspace.yaml   # minimumReleaseAge: 4320（cooldown）
├─ pnpm-lock.yaml
├─ vite.config.ts        # ライブラリモードで src/entry.ts をビルドする
└─ src/
   ├─ entry.ts           # 試作アダプタだけを読み込む入口（サイズの計測用）
   ├─ adapter.ts         # スロットのインターフェースに合わせた試作アダプタ
   └─ adapter.test.ts    # スロットの要件 R-1、R-2 … のテスト
```

候補名は、パッケージ名の `@` を除き、`/` を `-` に置き換えた小文字にします（例：`@pierre/diffs` → `pierre-diffs`）。

## package.json

```json
{
  "name": "oss-eval-<スロット名>-<候補名>",
  "private": true,
  "type": "module",
  "ossEval": { "slot": "<スロット名>", "candidate": "<パッケージ名>" },
  "scripts": {
    "build": "vite build",
    "test": "vitest run"
  },
  "dependencies": { "<パッケージ名>": "<完全なバージョン（例 1.2.3）>" },
  "devDependencies": { "typescript": "...", "vite": "...", "vitest": "..." }
}
```

- `ossEval.candidate` に書いたパッケージを、CIが足切りの条件で検査します。
- 候補のバージョンは `^` や `~` を付けずに書きます。
- `build` は、`dist/` に minify したバンドルを出力します（`vite.config.ts` で `build.minify` を有効にし、`build.lib.entry` を `src/entry.ts` にします）。React を使う候補では、`react`、`react-dom` をバンドルに含めない設定にします。

## pnpm-workspace.yaml

```yaml
minimumReleaseAge: 4320
```

試作ごとに置きます。このファイルがあるディレクトリが pnpm のルートになり、リポジトリのほかの場所の設定の影響を受けません。

## CIが行うこと

試作ごとに、次の順に実行します。1つでも失敗すると、CIが失敗します。

1. 前提の確認（`node .github/scripts/ossEvalCheck.mjs precheck <dir>`）：cooldown の設定、ロックファイル、`build`・`test` のスクリプト
2. `pnpm install --frozen-lockfile --ignore-scripts`
3. 足切りの条件 G-1〜G-5（`ossEvalCheck.mjs gate <dir>`）
4. `pnpm run build`
5. `pnpm run test`
6. S-2・S-4 の計測（`ossEvalCheck.mjs measure <dir>`）。値はジョブのサマリーに出ます

同じコマンドを手元（Codespaces など）でも実行できます。

## 片付け

ADRが決まったら（`accepted` または `rejected`）、`evaluations/<スロット名>/` を削除するPRを作ります。評価の記録とADRは残します。試作のコードは、記録のコミットから git の履歴でたどれます。
