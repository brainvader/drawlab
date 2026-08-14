---
name: agent-workflow
description: >
  開発時に Claude Code / Codex などのエージェントツールを使って
  パーツの検索・タグ付けやシェイプ調整を行うためのガイドライン。
---

# agent-workflow

## 1. 目的とスコープ

このドキュメントは、**開発者本人が VSCode 上の Claude Code / Codex 等のエージェントツールを使い、
自然言語でパーツ制作(検索・タグ付け・シェイプ調整)を行う際のルール**を定義する。

- 対象は開発時のコンテンツ制作作業のみ。エンドユーザーがアプリ内で使う
  `PartsSearch.tsx` / `ShapeLLMPanel.tsx`(`docs/ContextMap.html` 参照)とは別物であり、
  それらの実装状況とは独立している。
- APIキー・LLM APIの呼び出し・MCPサーバーはこのワークフローには一切登場しない。
  自然言語の解釈はエージェントツール自身が行い、ファイルシステム上のデータを直接読み書きする。

## 2. ファイル配置

```
src/
  assets/parts/<partType>/<part-id>.svg   # 手描きSVGパーツの実体
  data/parts-catalog.json                 # パーツのメタデータ一覧
```

`<partType>` は英語(`data-part` 属性と同じ語彙)。カタログの `category` は日本語(`CategoryTabs` の表示文言)。対応表:

| `partType`(フォルダ名 / `data-part`) | `category`(catalog.json) |
| --- | --- |
| eye | 目 |
| eyebrow | 眉 |
| nose | 鼻 |
| mouth | 口 |
| hair | 髪 |

左目のみを保存する。右目は実行時にミラーリングされる(`docs/ContextMap.html` の shape-canvas 説明を参照)。

## 3. カタログスキーマ (`src/data/parts-catalog.json`)

`PartUploadDialog.tsx` のフォームスキーマ(`docs/ContextMap.html`)のフィールドを再利用する、フラットなJSON配列。

| フィールド | 説明 |
| --- | --- |
| `id` | パーツの一意なID(kebab-case) |
| `label` | 表示名 |
| `category` | 上記対応表の日本語カテゴリ |
| `partType` | 上記対応表の英語パーツ種別 |
| `side` | `"left"` 固定(右目はミラーリング) |
| `difficulty` | 描き順の難易度(数値) |
| `desc` | パーツの説明文 |
| `impressions` | 印象タグの配列(例: `["クール", "シャープ"]`) |
| `tags` | 検索用タグの配列(`#`付きも可) |
| `svgPath` | SVGファイルへの相対パス |
| `normalizedViewBox` | SVGの `viewBox` |
| `anchorPoints` | 顔グリッドへの接続点(未使用時は `null`) |

**座標値はカタログJSONに複製しない。** `data-point-*` の現在値は常に `svgPath` が指すSVGファイル自体を正とする。カタログとSVGの間で値がずれることを防ぐため。

## 4. SVGの data-role / data-point 規約(再掲)

技術仕様の正典は `docs/ContextMap.eye.html` であり、ここではフォークしない。要点のみ再掲する。

- 各パーツは `<g data-part="eye" data-side="left">` でラップし、内部のサブシェイプに `data-role` を付与する(描画順=文書順)。
- コントロールポイントは `data-point-<name>="x,y"` 属性で表現する(正規化された座標系)。

| `data-point` 名 | 意味 |
| --- | --- |
| `inner-canthus` | 目頭 |
| `outer-canthus` | 目尻 |
| `upper-apex` | 上ライン頂点 |
| `lower-nadir` | 下ライン底点 |
| `pupil-center` | 瞳孔中心 |

基準ルール(`docs/ContextMap.eye.html` より): 目頭・目尻の y 座標が揃っている状態が「水平な目」。
`outer-canthus.y < inner-canthus.y` → つり目 ／ `outer-canthus.y > inner-canthus.y` → たれ目。

全体の位置・スケール・回転は `transform` 系の操作であり、`<g transform>` に対して行う。
`data-point-*` を動かして表現してはならない。

## 5. 自然言語指示 → data-point操作の対応表

| 指示例 | 操作対象 | 備考 |
| --- | --- | --- |
| つり目にして / 目尻を上げて | `outer-canthus.y` を減少 | `inner-canthus.y` は不変(仕様に明記) |
| たれ目にして / 目尻を下げて | `outer-canthus.y` を増加 | つり目ルールの対称形(推定・要確認) |
| 目頭を上げて / 下げて | `inner-canthus.y` を増減 | 仕様のパラメータ表に既出 |
| 目を開ける / 閉じる | `upper-apex.y` を増減 | `eye-openness` |
| ジト目にして | `upper-apex.y` を下げ、かつ `lower-nadir.y` を上げる(同時操作) | `jito-eye`。単一ポイントの操作ではない |
| 瞳孔・虹彩を大きく | `iris` / `pupil` の `r` 属性 | `pupil-center` の座標は変更しない |
| もっと大きく(曖昧) | **要確認** | 虹彩サイズかパーツ全体スケールか判別できない。黙って推測せず開発者に確認する |

## 6. 編集手順(エージェント向け)

1. 開発者の発言から対象の `svgPath` を特定する。
2. 上の対応表で指示を分類する(該当しない指示は推測せず確認する)。
3. 対象の `data-point-<name>` を持つ**すべての**サブシェイプを更新する
   (例: `outer-canthus` は `white-eye` / `lower-lid` / `upper-lid` に重複して存在するため、全箇所を整合させる)。
4. 対応する `d` / `cx,cy` などの実座標も、更新した `data-point-*` の値と一致させる。
5. 上記以外の `data-point-*` は一切変更しない。
6. 変更後、何を変更し何を変更しなかったかを要約して開発者に提示する。
   最終確認は `git diff` で行うことをリマインドする。

## 7. プロンプト例

**検索・タグ付け:**

- 「クールな目で検索して、catalog.json から合いそうな目パーツを教えて」
- 「眉パーツで初心者向けタグが付いているものを一覧して」(該当なしなら正直にそう答える)
- 「この新しいSVG(eye-jito.svg)を目カテゴリのパーツとして catalog.json に登録して。ラベルは『ジト目』、印象は『クール』『気だるい』、タグは『#ジト目』」

**シェイプ調整:**

- 「eye-basic.svg をつり目にして」
- 「eye-tsurime.svg を、目尻のYだけ5下げて、たれ目寄りに戻して」
- 「eye-basic.svg の瞳孔をひとまわり大きくして」

## 8. 非対象

MCPサーバー・Tauriコマンド経由のAPI呼び出し・APIキー管理は、このワークフローの対象外。
`PartsSearch.tsx` / `ShapeLLMPanel.tsx` を実際にエンドユーザー向け機能として実装する際は、
別途このドキュメントとは異なる設計(APIキーの扱いを含む)が必要になる。
