# recipes

レシピを1つずつディレクトリに分けて置きます。

```text
recipes/<レシピ名>/
├─ README.md        # 使うOSSとバージョン、組み合わせ方、取り込み手順
├─ src/slots/       # OSSを替える可能性がある部分のインターフェース
├─ src/adapters/    # OSSを使った既定の実装
├─ src/presets/     # 既定のアダプタで組み立てたコンポーネント
└─ example/         # 動作確認用の最小アプリ。CIでビルドとテストを行う
```

最初のレシピは `diff-viewer`（差分ビューア）です。要件は `docs/features/ui-recipes-requirements.md` の6章にあります。
