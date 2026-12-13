# face-composer 統合計画

face-composer(`../face-composer`、ブランチ `feature/placement-flip-undo`)で動いている SVG パーツの取り込み・配置・書き出し・Undo を、DrawLab の設計(部位レイヤー、制御点つきパーツ、カタログ)に合わせて移す。

順番は core → キャラクリエイター → シェイプエディター → 図鑑。各段階はテストファイル(= コンテキスト)を書くところから始める(`AGENT.md`)。

## 決定事項

- 2026-11-01:テストより機能を優先する方針に変更(テストは座標変換など間違えやすい箇所だけ)。

- 本体は DrawLab。face-composer は移植元として参照するだけ。
- 最初から Tauri で作る。UI 部品は `pnpm dev`(ブラウザ)、保存・SQLite が絡むものは `pnpm tauri dev` で確認する。
- 顔テンプレートは部位ごとの **枠(矩形)** を持つ。face-composer の下絵の枠に、眉・髪の枠を足す。faceGrid の基準点だけの形式はやめる。
- ルーターは React Router(ハッシュルーティング)。
- `src/core/` は UI と Tauri に依存しない。

## 0. 準備

- [x] face-composer と DrawLab の未コミット変更をコミット
- [x] Tauri プラグイン `sql`(sqlite)・`dialog`・`fs` を追加
- [x] SQLite の初期スキーマ(`src-tauri/src/migrations/0001_init.sql`:`parts`・`characters`)
- [x] 初回起動時に `parts-catalog.json` を `parts` に投入(`src/storage/bootstrap.ts`)
- [x] 画面遷移の土台(`/`・`/chara-creator/:charaId`・`/catalog`・`/shape-editor`)

## 1. core(`src/core/`) — 完了

`import.ts`・`part.ts`・`template.ts`・`character.ts`・`render.ts`・`export.ts` を実装済み。Undo は `src/store/creator.ts` に入れた(`history.ts` は作っていない)。

| ファイル | face-composer から移すもの | 新しく足すもの |
| --- | --- | --- |
| `import.ts` | `svg.ts` の安全な取り込み | 許可リストに `data-part`・`data-side`・`data-role`・`data-point-*` |
| `part.ts` | `PartDefinition` | カタログ情報、カタログと SVG の読み込み |
| `template.ts` | `anchors.ts` の枠への収め方 | 眉・髪(前・後)の枠 |
| `character.ts` | `project.ts` の検証、`store.ts` の操作 | 部位レイヤー、自由配置の枠、左右ペア(`spacing`)、色の上書き |
| `render.ts` / `export.ts` | `instanceTransform`・`exportSvg`・`exportPng` | 枠基準の相対配置、ペアの反転描画、色の適用 |
| `history.ts` | `store.ts` の操作履歴(ドラッグを1回分にまとめる) | 汎用化 |

キャラクターのデータ:

```ts
Character {
  template: 'face'
  layers: [{
    slot: 'eye' | 'eyebrow' | 'nose' | 'mouth' | 'outline' | 'hair_back' | ... | 'free'
    partId: string
    transform: { x, y, scaleX, scaleY, rotation }   // 枠を基準にした相対値
    pair?: { spacing: number }     // 目・眉は左だけ持ち、右は描画時に反転
    shape?: { points: { [point]: [dx, dy] }, iris, pupil, upper, lower }  // 制御点の移動量と、虹彩・瞳孔・線の倍率。パーツ本体は書き換えない
    color?: { line, fill, iris, ... }
  }]
}
```

## 2. キャラクリエイター(`src/components/editor/`) — ほぼ完了

実装済み:プロジェクト一覧、部位選択、左右ペア、ドラッグ・数値調整、色、Undo、SQLite 自動保存、SVG/PNG 書き出し、SVG 取り込み(キャラに埋め込み)。
未確認:Tauri アプリ上での自動保存と保存ダイアログからの書き出し。未実装:E2E。

| ContextMap の部品 | 移すもの |
| --- | --- |
| `CharaPreview.tsx` | `Canvas.tsx`・`PlaceholderGuide.tsx` |
| `ParamsPanel.tsx` | 右パネル + 眉間の幅・色 |
| `CategoryRail.tsx` / `PartsPanel.tsx` | 部位を選び、カードからパーツを選ぶ |
| `TopBar.tsx` | 保存・SVG/PNG 書き出し・Undo |

- 保存は SQLite、書き出しは保存ダイアログ + `fs`、未保存の警告はウィンドウを閉じるときのイベント。
- プロジェクト一覧(新規作成・読み込み)。
- E2E:新規作成 → パーツ選択 → 保存 → PNG 書き出し。
- lucide-react は v1 系。face-composer(0.468)のアイコン名を移すときに確認する。

## 3. シェイプエディター(`src/components/shape/` + `src/core/shape.ts`) — ほぼ完了

実装済み:下記のすべて(言葉での調整を除く)。目だけが対象で、5つの制御点がそろったパーツを編集できる。登録したパーツのSVGは SQLite の `parts.svg` に入り、ID は同梱パーツと衝突しないよう `eye-u0001` 形式にする。
未確認:Tauri アプリ上での図鑑登録とキャラへの反映の保存。

- 制御点の読み取りと差分適用。同じ制御点を持つ部品をすべて更新する(`agent-workflow.md` §6)。
- 5点のドラッグ、右目の自動反転、パラメータ、プリセット、Undo。
- 「キャラクリエイターで使う」→ レイヤーの `shape` 差分。「図鑑に登録」→ 新しいパーツ。
- 言葉での調整(`ShapeLLMPanel`)は対象外(`agent-workflow.md` §8)。
- 仕様は `ContextMap.eye.html`。

## 4. パーツ図鑑(`src/components/catalog/`)

- 部位・印象・タグの絞り込み、FTS5 全文検索。
- パーツ登録(SVG は `core/import.ts`、ID は既存の採番規則)。
- 後回し:自然言語検索、描き順アニメーション、なぞり練習。
