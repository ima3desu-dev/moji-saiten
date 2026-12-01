# 手書き文字 採点アプリ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 練習用紙を印刷し、書いた用紙をスマホで撮ると、端末内だけで1文字ずつ採点・アドバイス・履歴表示をするWebアプリ(PWA)を作る。

**Architecture:** 画像処理と採点は、`GrayImage`(幅・高さ・Uint8Array)を受け渡す純粋関数として `src/core` `src/sheet` `src/reader` `src/scoring` に置く。こうすることで、Node(Vitest)でも合成画像でテストできる。用紙のレイアウトは `src/sheet/layout.ts` の1か所で定義し、印刷(SVG)と読み取りの両方が使う。採点は `Scorer` インターフェースで差し替えられるようにする。UIは `src/ui` にフレームワークなしのTypeScriptで書く。

**Tech Stack:** Vite 6, TypeScript (strict), Vitest, @techstark/opencv-js(マーク検出・透視変換), @napi-rs/canvas(テスト時のみ: 字の描画・SVGのラスタ化), Klee One フォント(@fontsource/klee-one をもとに fonttools で1つのTTFにまとめる), vite-plugin-pwa, Playwright(スモークテスト)。

**Spec:** `docs/superpowers/specs/2026-12-01-moji-saiten-design.md`

## Global Constraints

- 画像を外部に送信しない。`fetch` / XHR / WebSocket を `src/` で使わない(PWAのキャッシュを除く)。
- 採点は決定的にする。`Math.random` を `src/` で使わない。
- 対象文字: ひらがな46字 → 6セット、小1漢字80字 → 10セット。1セットは最大8文字。
- 点数: 形50 + 大きさ・位置25 + バランス25 = 100。1文字の点数は記入されたマスの平均。合計点は用紙全体の記入マスの平均。
- 点数の目安: ていねいな字は80〜90点台、雑な字は50〜60点台、違う字でない限り30点未満にしない。換算式としきい値はすべて `src/scoring/config.ts` に置く。
- 安定性: 同じ字を撮り直したときの1文字の点数の差は±5点以内。
- 白黒印刷でも動く。補助線は色ではなく位置で取り除く。
- お手本フォントは Klee One(OFL)。ライセンス文 `public/fonts/OFL.txt` を同梱する。
- 子ども向けの文言は前向きな言い方にする。アドバイスの文言は `src/scoring/advice.ts` に集める。
- ストレージが使えない環境でも、採点と結果表示は動く。

## Review Focus

1. **横向き・上下逆さまの写真**: 用紙を逆さまや横向きに撮っても読めること。左上マークだけ中抜きの形にして、向きを判定する(Task 6 のテスト `reads_upside_down_photo`)。
2. **大きな写真(12MP以上)**: スマホのメモリで落ちないこと。処理前に長辺を2000pxに縮小する(Task 6 のテスト `downscales_large_input`)。
3. **ブラウザが印刷時に縮小した用紙(「用紙に合わせる」≈95%)**: マーク基準の補正で、正しく読めること(Task 12 のテスト `scores_sheet_printed_at_95_percent`)。
4. **薄い鉛筆の字**: 未記入と誤判定しないこと(Task 7 のテスト `light_pencil_is_not_empty`)。
5. **用紙IDが読めない・存在しないセット**: 低い点数を付けず、手動選択に回すこと(Task 7 のテスト `invalid_checksum_returns_null`、Task 12 のテスト `unknown_sheet_asks_manual_selection`)。

---

## ファイル構成

```
moji-saiten/
  package.json, tsconfig.json, vite.config.ts, vitest.config.ts, index.html
  scripts/build-font.py           Klee One のサブセットTTFを作る
  public/fonts/KleeOne-Regular-subset.ttf, OFL.txt
  src/data/sets.ts                練習セットの定義
  src/core/image.ts               GrayImage と基本処理
  src/sheet/layout.ts             用紙レイアウト(唯一の定義)
  src/sheet/sheetId.ts            用紙IDの符号化・復号
  src/sheet/renderSheet.ts        印刷用SVG
  src/reader/cv.ts                OpenCV.js の読み込み
  src/reader/detectSheet.ts       マーク検出・向き判定・透視変換
  src/reader/readSheet.ts         ID読み取り・マス切り出し・補助線除去
  src/scoring/types.ts            Scorer, CellResult など
  src/scoring/glyph.ts            お手本画像を作る GlyphRenderer
  src/scoring/features.ts         特徴量(外接矩形・重心・細線化・chamfer)
  src/scoring/config.ts           換算式・しきい値
  src/scoring/advice.ts           アドバイス文言
  src/scoring/imageCompareScorer.ts
  src/scoring/aggregate.ts        文字・用紙の点数集計
  src/store/storage.ts            安全なストレージ(失敗時はメモリ)
  src/store/profiles.ts           子どもの登録・選択
  src/store/history.ts            採点履歴・前回との差
  src/app/gradePhoto.ts           写真 → 採点結果の全体処理
  src/ui/*.ts, src/ui/style.css   画面
  test/helpers/canvasNode.ts      Node用 GlyphRenderer・SVGラスタ化
  test/helpers/synth.ts           合成「撮影写真」の生成
```

---

### Task 1: プロジェクトの土台・フォント・練習セット

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `.gitignore`
- Create: `scripts/build-font.py`, `public/fonts/KleeOne-Regular-subset.ttf`, `public/fonts/OFL.txt`
- Create: `src/data/sets.ts`
- Test: `test/data/sets.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface PracticeSet { id: number; name: string; chars: string[] } // chars.length <= 8
  export const PRACTICE_SETS: PracticeSet[];
  export function getSet(id: number): PracticeSet | undefined;
  export const ALL_CHARS: string[]; // 全セットの文字(重複なし)
  ```

- [ ] **Step 1: 土台を作る**: Vite(vanilla-ts)、Vitest、TypeScript strict。npm scripts は `dev`、`build`、`test`(`vitest run`)、`e2e`。

- [ ] **Step 2: 失敗するテストを書く**: `test/data/sets.test.ts`
  ```ts
  test('hiragana sets', () => {
    const h = PRACTICE_SETS.filter(s => s.id < 6);
    expect(h).toHaveLength(6);
    expect(h.flatMap(s => s.chars).join('')).toBe('あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん');
  });
  test('grade-1 kanji sets', () => {
    const k = PRACTICE_SETS.filter(s => s.id >= 6);
    expect(k).toHaveLength(10);
    expect(new Set(k.flatMap(s => s.chars)).size).toBe(80);
    expect(k.flatMap(s => s.chars).join('')).toBe('一右雨円王音下火花貝学気九休玉金空月犬見五口校左三山子四糸字耳七車手十出女小上森人水正生青夕石赤千川先早草足村大男竹中虫町天田土二日入年白八百文木本名目立力林六');
  });
  test('ids 0..15 unique, each set 1..8 chars', ...);
  ```

- [ ] **Step 3: 実行して失敗を確認**: `npx vitest run test/data/sets.test.ts` → FAIL(モジュールがない)

- [ ] **Step 4: `src/data/sets.ts` を実装**: ひらがなは五十音順に8字ずつ区切る(最後のセットは6字)。名前は「ひらがな①」〜「ひらがな⑥」。漢字は上の順に8字ずつ区切り、名前は「1年 漢字①」〜「1年 漢字⑩」。

- [ ] **Step 5: フォントを作る**: `scripts/build-font.py` を書く。`npm pack @fontsource/klee-one` の `files/klee-one-*-400-normal.woff` から、`ALL_CHARS` と「0-9 ①-⑩ ひらがな」(見出し用)を含むサブセットを fontTools でそれぞれ作り、`fontTools.merge` で1つのTTFにまとめる。最後に、必要な全文字がcmapにあることを確認し、なければ終了コード1で終わる。対象文字は引数またはstdinで受け取る。実行: `pip install fonttools brotli && python3 scripts/build-font.py` → `public/fonts/KleeOne-Regular-subset.ttf`。OFL.txt はパッケージの LICENSE をコピーする。

- [ ] **Step 6: テストを実行して成功を確認**: `npx vitest run` → PASS

- [ ] **Step 7: コミット**: `git commit -m "feat: プロジェクト土台・練習セット・Klee Oneサブセット"`

---

### Task 2: GrayImage と基本の画像処理

**Files:**
- Create: `src/core/image.ts`
- Test: `test/core/image.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface GrayImage { width: number; height: number; data: Uint8Array } // 0=黒,255=白
  export interface BinaryImage { width: number; height: number; data: Uint8Array } // 1=インク,0=背景
  export interface Rect { x: number; y: number; w: number; h: number }
  export function createGray(w: number, h: number, fill?: number): GrayImage;
  export function rgbaToGray(rgba: Uint8ClampedArray, w: number, h: number): GrayImage;
  export function crop(img: GrayImage, r: Rect): GrayImage;
  export function resize(img: GrayImage, w: number, h: number): GrayImage; // 双線形
  export function otsuThreshold(img: GrayImage): number;
  export function binarize(img: GrayImage, threshold: number): BinaryImage; // value < threshold → 1
  export function inkCount(b: BinaryImage): number;
  export function boundingBox(b: BinaryImage): Rect | null; // インクなし → null
  export function removeSmallComponents(b: BinaryImage, minPixels: number): BinaryImage; // 8連結
  ```

- [ ] **Step 1: 失敗するテストを書く**: 次のテストを書く。
  - `otsu_separates_two_levels`: 値が30と220の画像 → しきい値が30より大きく220以下
  - `bbox_of_square`: 10×10の中の(2,3)-(5,7)にインク → `{x:2,y:3,w:4,h:5}`
  - `bbox_empty_is_null`
  - `removes_isolated_dots`: 1px の点が消え、20px の線が残る
  - `resize_preserves_uniform_value`

- [ ] **Step 2: 失敗を確認**: `npx vitest run test/core` → FAIL

- [ ] **Step 3: `src/core/image.ts` を実装**

- [ ] **Step 4: 成功を確認**: `npx vitest run test/core` → PASS

- [ ] **Step 5: コミット**

---

### Task 3: 用紙レイアウトと用紙ID

**Files:**
- Create: `src/sheet/layout.ts`, `src/sheet/sheetId.ts`
- Test: `test/sheet/sheetId.test.ts`, `test/sheet/layout.test.ts`

**Interfaces:**
- Produces(単位はすべてmm、用紙左上が原点):
  ```ts
  export const PAGE = { w: 210, h: 297 };
  export const MARKER = { size: 10, inset: 10, ringInner: 5 }; // 四隅の正方形。左上だけ中央 5mm を白抜き(向き判定用)
  export const MARKER_CENTERS: { tl: Pt; tr: Pt; br: Pt; bl: Pt }; // 中心 = inset + size/2
  export const ID_BITS = { count: 8, size: 5, gap: 3, y: 12.5 }; // 上辺の中央に並べた8マス(左から bit7..bit0)
  export const GRID = { cols: 5, rows: 8, cell: 28, gapX: 2, gapY: 3, top: 40 }; // col0=お手本, col1..4=練習
  export function idBitRect(i: number): Rect;
  export function cellRect(row: number, col: number): Rect; // GRID を横中央に配置
  export interface Pt { x: number; y: number }
  // sheetId.ts
  export function encodeSheetId(setId: number): boolean[]; // 長さ8: 上位6bit=setId(0..63)、下位2bit=(1の個数 mod 4)
  export function decodeSheetId(bits: boolean[]): number | null; // チェックサム不一致 → null
  ```

- [ ] **Step 1: 失敗するテストを書く**:
  - `roundtrip_all_ids`: 0..63 で encode→decode が一致
  - `invalid_checksum_returns_null`: 1bit 反転 → null
  - `cells_inside_markers_and_not_overlapping`: 40マスすべてが四隅マークの内側にあり、互いに重ならない
  - `grid_below_id_strip`: `cellRect(0,0).y > ID_BITS.y + ID_BITS.size`

- [ ] **Step 2: 失敗を確認** → FAIL
- [ ] **Step 3: 実装**
- [ ] **Step 4: 成功を確認** → PASS
- [ ] **Step 5: コミット**

---

### Task 4: 印刷用SVG

**Files:**
- Create: `src/sheet/renderSheet.ts`
- Test: `test/sheet/renderSheet.test.ts`

**Interfaces:**
- Consumes: `layout.ts`, `encodeSheetId`, `PracticeSet`
- Produces:
  ```ts
  export function renderSheetSvg(set: PracticeSet, fontFamily?: string): string;
  // <svg width="210mm" height="297mm" viewBox="0 0 210 297">。
  // 黒(#000)のマーク4つ(左上は中抜き)、黒のIDマス(bit=1のみ)、セット名。
  // お手本マス: 字を Klee One、fill #b0b0b0、マスの75%の大きさで中央に。
  // 練習マス: 枠線 stroke #c8c8c8 幅0.3、十字の補助線 #c8c8c8 幅0.2、点線(dasharray 1 1)。
  // 8文字未満のセットは、残りの行を描かない。
  ```

- [ ] **Step 1: 失敗するテストを書く**(DOMParser には jsdom 環境を使う):
  - `has_four_markers_and_id_bits`: `data-role="marker"` が4つ。`data-role="idbit"` の数が `encodeSheetId(id)` の true の数と一致する
  - `has_model_chars_in_order`: `data-role="model"` の text が set.chars と同じ順
  - `practice_cell_count`: `data-role="practice"` が chars.length×4
  - `short_set_renders_fewer_rows`: 6字のセット → model が6つ

- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**
- [ ] **Step 5: コミット**

---

### Task 5: Node用テストヘルパー(お手本の描画・合成写真)

**Files:**
- Create: `src/scoring/glyph.ts`(インターフェースとブラウザ実装)
- Create: `test/helpers/canvasNode.ts`, `test/helpers/synth.ts`
- Test: `test/helpers/synth.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // src/scoring/glyph.ts
  export interface GlyphRenderer { render(char: string, sizePx: number): GrayImage } // 白背景に黒で、正方形の中央に 75% の大きさで描く(SVG のお手本と同じ比率)
  export function createBrowserGlyphRenderer(fontFamily: string): GlyphRenderer; // OffscreenCanvas
  // test/helpers/canvasNode.ts
  export const nodeGlyphRenderer: GlyphRenderer; // @napi-rs/canvas、Klee One を GlobalFonts で登録
  export function rasterizeSvg(svg: string, pxPerMm: number): GrayImage;
  // test/helpers/synth.ts
  export interface Stroke { char: string; scale?: number; dx?: number; dy?: number; sx?: number; sy?: number; weight?: 400|600; gray?: number }
  // scale: 0.75基準の倍率、dx/dy: マス幅に対する割合のずれ、sx/sy: 縦横の伸縮、gray: 線の濃さ(既定 60)
  export function fillSheet(set: PracticeSet, writing: (row: number, attempt: number) => Stroke | null, pxPerMm?: number): GrayImage; // 既定 6px/mm
  export interface PhotoOpts { rotateDeg?: number; perspective?: number; scale?: number; light?: number; noise?: number; blur?: number; seed: number; outW?: number; outH?: number }
  export function simulatePhoto(sheet: GrayImage, opts: PhotoOpts): { rgba: Uint8ClampedArray; width: number; height: number }; // 背景(机)の上に置いて撮った写真を模擬する。乱数は seed 付き
  ```

- [ ] **Step 1: 失敗するテストを書く**:
  - `glyph_has_ink_centered`: 「山」を200pxで描く → インクの外接矩形の中心が (100±10, 100±10)
  - `filled_sheet_has_ink_in_practice_cells`
  - `photo_is_deterministic_for_seed`: 同じ seed → 同じバイト列

- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**
- [ ] **Step 5: コミット**

---

### Task 6: 用紙の検出と透視補正

**Files:**
- Create: `src/reader/cv.ts`, `src/reader/detectSheet.ts`
- Test: `test/reader/detectSheet.test.ts`

**Interfaces:**
- Consumes: `layout.ts`、`GrayImage`、テスト用の `synth.ts`
- Produces:
  ```ts
  export function loadCv(): Promise<typeof cv>; // 一度だけ読み込む。Node でも動く
  export type DetectFailure = 'markers_not_found' | 'too_blurry' | 'too_small';
  export const SHEET_PX_PER_MM = 4; // 補正後の画像は 840×1188
  export function detectSheet(rgba: Uint8ClampedArray, w: number, h: number):
    Promise<{ ok: true; sheet: GrayImage } | { ok: false; reason: DetectFailure }>;
  ```
- 手順: 長辺が2000pxを超えたら縮小する → 濃淡化 → 適応的2値化 → 輪郭を4角形に近似 → ほぼ正方形で面積の近い4つを、凸包の四隅として選ぶ → 中抜きのもの(中心が白)を左上として向きを決める → `getPerspectiveTransform`/`warpPerspective` で `MARKER_CENTERS × SHEET_PX_PER_MM` に合わせる。ぼやけ判定は、補正後の画像のラプラシアン分散を `config` のしきい値と比べる。用紙の幅が600px未満なら `too_small`。

- [ ] **Step 1: 失敗するテストを書く**:
  - `detects_straight_photo`: 補正後の画像で、左上マークの中心が (60, 60)±4px
  - `detects_rotated_and_perspective`: rotateDeg 12、perspective 0.15
  - `reads_upside_down_photo`: rotateDeg 180 → 左上マークが正しい位置
  - `reads_landscape_photo`: rotateDeg 90
  - `downscales_large_input`: 4000×3000 の入力 → 例外が出ず ok
  - `missing_corner_fails`: 右下を切り取った写真 → `markers_not_found`
  - `blurry_fails`: blur 8 → `too_blurry`

- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**: `npx vitest run test/reader/detectSheet.test.ts`
- [ ] **Step 5: コミット**

---

### Task 7: 用紙IDの読み取りとマスの切り出し

**Files:**
- Create: `src/reader/readSheet.ts`
- Test: `test/reader/readSheet.test.ts`

**Interfaces:**
- Consumes: `detectSheet` の出力 `sheet: GrayImage`(4px/mm)、`layout.ts`、`decodeSheetId`
- Produces:
  ```ts
  export function readSheetId(sheet: GrayImage): number | null; // 各IDマス中央 60% の平均濃度 < 128 → 1
  export interface CellImage { row: number; attempt: number; ink: BinaryImage; empty: boolean } // attempt 0..3, ink はマス内部(枠の内側 1mm を除く)
  export function extractCells(sheet: GrayImage, charCount: number): CellImage[];
  ```
- 補助線の除去: マスの切り出し前に、用紙全体の背景の明るさを推定する(大きめのぼかし)。それで割って明るさむらを除く → 2値化(Otsu、ただし上限は `config.inkThresholdMax`)。そのあと、既知の補助線の位置(十字の中央線 ±0.6mm)で、その線に沿った細い(幅 ≤ `config.guideMaxWidthPx`)ランだけを消す。最後に `removeSmallComponents`。インクが `config.emptyInkRatio` 未満なら `empty`。

- [ ] **Step 1: 失敗するテストを書く**:
  - `reads_id_from_rendered_sheet`: 全16セットで `readSheetId(rasterizeSvg(renderSheetSvg(set), 4)) === set.id`
  - `invalid_checksum_returns_null`: IDマスを1つ塗りつぶした画像 → null
  - `blank_cells_are_empty`: 何も書いていない用紙 → 全マス empty(補助線が残っていない)
  - `written_cells_not_empty`
  - `light_pencil_is_not_empty`: gray 150 の薄い字 → empty でない
  - `stroke_crossing_guide_survives`: 縦線「一」を補助線上に書く → 中央部分のインクが消えない(インク量が元の90%以上)

- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**
- [ ] **Step 5: コミット**

---

### Task 8: 採点の型・特徴量

**Files:**
- Create: `src/scoring/types.ts`, `src/scoring/features.ts`
- Test: `test/scoring/features.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // types.ts
  export interface CharInfo { char: string; setId: number; row: number }
  export type AdviceKey = 'bigger'|'smaller'|'left'|'right'|'up'|'down'|'taller'|'wider'|'shape'|'wrongChar'|'great';
  export interface CellResult { empty: boolean; total: number; shape: number; sizePos: number; balance: number; advice: AdviceKey; wrongChar: boolean }
  export interface Scorer { id: string; score(cell: CellImage, model: CharInfo): Promise<CellResult> }
  // features.ts
  export interface Features { bbox: Rect; cellSize: number; centroid: Pt; aspect: number; quadrantInk: [number, number, number, number] /* 外接矩形内の TL,TR,BL,BR の割合 */ }
  export function computeFeatures(b: BinaryImage): Features | null;
  export function normalizeToBox(b: BinaryImage, size: number): BinaryImage; // 外接矩形を、縦横比を保って size×size の中央に
  export function skeletonize(b: BinaryImage): BinaryImage; // Zhang-Suen
  export function chamferDistance(a: BinaryImage, b: BinaryImage): number; // 双方向の平均距離(px)。距離変換を使う
  ```

- [ ] **Step 1: 失敗するテストを書く**:
  - `identical_chamfer_zero`
  - `shifted_line_chamfer_equals_shift`: 3px ずらした線 → 3±0.5
  - `skeleton_of_thick_line_is_thin`: 7px幅の線 → どの列でも幅 ≤ 2
  - `quadrant_ink_sums_to_one`
  - `normalize_centers_content`

- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**
- [ ] **Step 5: コミット**

---

### Task 9: 画像比較による採点とアドバイス

**Files:**
- Create: `src/scoring/config.ts`, `src/scoring/advice.ts`, `src/scoring/imageCompareScorer.ts`
- Test: `test/scoring/imageCompareScorer.test.ts`

**Interfaces:**
- Consumes: `GlyphRenderer`、`features.ts`、`CellImage`
- Produces:
  ```ts
  export function createImageCompareScorer(glyphs: GlyphRenderer, cfg?: ScoringConfig): Scorer; // id 'image-compare-v1'
  export const ADVICE_TEXT: Record<AdviceKey, string>;
  export const DEFAULT_CONFIG: ScoringConfig; // 下記の値を初期値に
  ```
- 採点の考え方:
  - **形(50点)**: 書いた字とお手本を、それぞれ `normalizeToBox(…, 64)` → `skeletonize`。chamfer距離 d から `50 * clamp(1 - (d - shapeD0)/(shapeD1 - shapeD0), 0, 1)` とする。
  - **大きさ・位置(25点)**: 外接矩形の大きい方の辺とお手本の比 r、重心のマス中心からのずれ(マス幅比)e。
  - **バランス(25点)**: 縦横比の差(log比)と、quadrantInk の差(L1)。
  - 各減点のうち「満点からの減り」が一番大きい項目からアドバイスを決める(例: 大きさなら r<1 → `bigger`)。合計が `greatThreshold`(90)以上なら `great`。形が `wrongCharShape` 未満なら `wrongChar=true`、アドバイスは `wrongChar`。
  - 30点を下回らない(`wrongChar` を除く)。
- 文言(例): `bigger`「もう少し 大きく 書いてみよう」、`smaller`「マスから はみ出さないように 少し小さく」、`left`「少し 左に よっているよ。まん中に 書こう」(right/up/down も同じ形)、`taller`「もう少し たてながに してみよう」、`wider`「もう少し よこに ひろげてみよう」、`shape`「お手本を よく見て、線の 長さや 向きを くらべてみよう」、`wrongChar`「お手本と ちがう 字に なっているかも。もう一度 見てみよう」、`great`「とても じょうず!この 調子!」

- [ ] **Step 1: 失敗するテストを書く**(nodeGlyphRenderer と合成マス画像を使う):
  - `model_font_scores_high`: Klee One 600 で書いた字(全126字)→ すべて total ≥ 85
  - `small_char_advises_bigger`: scale 0.55 → sizePos が下がり、advice `bigger`
  - `offset_advises_direction`: dx +0.2(右にずらす)→ advice `right`。キー名は「寄っている向き」を表す(`right` の文言は「少し 右に よっているよ。まん中に 書こう」)
  - `stretched_advises_taller_or_wider`: sx 1.4 → `taller`
  - `different_char_flags_wrong`: お手本「山」に「川」を書く → wrongChar true
  - `messy_in_50_60_range`: scale 0.7, dx 0.12, sx 1.25 の組み合わせ → 45 ≤ total ≤ 70
  - `deterministic`: 同じ入力を2回 → 同じ結果
  - `floor_at_30`: wrongChar でない極端な崩れ → total ≥ 30

- [ ] **Step 2: 失敗を確認**
- [ ] **Step 3: 実装する**: `DEFAULT_CONFIG` の各しきい値は、Step 1 のテストが通るように合成データで調整する。調整用の値はすべて config に置く。
- [ ] **Step 4: 成功を確認**: `npx vitest run test/scoring`
- [ ] **Step 5: コミット**

---

### Task 10: 点数の集計

**Files:**
- Create: `src/scoring/aggregate.ts`
- Test: `test/scoring/aggregate.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface CharSummary { char: string; row: number; score: number | null; cells: CellResult[]; advice: AdviceKey | null } // advice は最低点のマスのもの
  export interface SheetResult { setId: number; total: number | null; chars: CharSummary[]; scorerId: string }
  export function aggregate(setId: number, chars: string[], cells: { row: number; result: CellResult }[], scorerId: string): SheetResult;
  ```
  点数は四捨五入した整数。記入マスが0なら null。

- [ ] **Step 1: 失敗するテストを書く**: `averages_only_filled_cells`(80, 90, 未記入, 未記入 → 85)、`all_empty_char_is_null`、`sheet_total_is_mean_of_filled_cells`(文字の平均の平均ではない)
- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**
- [ ] **Step 5: コミット**

---

### Task 11: ストレージ・子ども・履歴

**Files:**
- Create: `src/store/storage.ts`, `src/store/profiles.ts`, `src/store/history.ts`
- Test: `test/store/*.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface KV { get(k: string): string | null; set(k: string, v: string): void }
  export function createSafeStorage(backing?: Storage): KV & { persistent: boolean }; // 読み書きが例外を出したらメモリに切り替え、persistent=false
  export interface Profile { id: string; name: string } // id は連番文字列 'p1','p2'…(乱数を使わない)
  export function listProfiles(kv: KV): Profile[];
  export function addProfile(kv: KV, name: string): Profile; // 名前は前後の空白を除く。空なら例外
  export function renameProfile(kv: KV, id: string, name: string): void;
  export function removeProfile(kv: KV, id: string): void; // その子の履歴も消す
  export function getLastProfileId(kv: KV): string | null; export function setLastProfileId(kv: KV, id: string): void;
  export interface HistoryEntry { at: string /* ISO */; profileId: string; setId: number; total: number | null; chars: { char: string; score: number | null }[] }
  export function addHistory(kv: KV, e: HistoryEntry): void;
  export function listHistory(kv: KV, profileId: string): HistoryEntry[]; // 新しい順
  export function previousCharScore(kv: KV, profileId: string, char: string, before: string): number | null;
  export function previousSetTotal(kv: KV, profileId: string, setId: number, before: string): number | null;
  ```
  キー: `moji.profiles`、`moji.lastProfile`、`moji.history.<profileId>`。

- [ ] **Step 1: 失敗するテストを書く**: `throwing_storage_falls_back_to_memory`(setItem が例外を出す Storage)、`history_is_per_profile`、`previous_score_ignores_other_child`、`remove_profile_removes_history`、`empty_name_rejected`
- [ ] **Step 2〜4: 失敗確認 → 実装 → 成功確認**
- [ ] **Step 5: コミット**

---

### Task 12: 写真 → 採点結果の全体処理と、安定性のテスト

**Files:**
- Create: `src/app/gradePhoto.ts`
- Test: `test/app/gradePhoto.test.ts`

**Interfaces:**
- Consumes: `detectSheet`, `readSheetId`, `extractCells`, `getSet`, `Scorer`, `aggregate`
- Produces:
  ```ts
  export type GradeOutcome =
    | { kind: 'ok'; result: SheetResult; cells: CellImage[] }
    | { kind: 'retake'; reason: DetectFailure }
    | { kind: 'chooseSheet'; sheet: GrayImage }; // ID が読めない、またはセットが存在しない
  export function gradePhoto(rgba: Uint8ClampedArray, w: number, h: number, scorer: Scorer, forcedSetId?: number): Promise<GradeOutcome>;
  ```

- [ ] **Step 1: 失敗するテストを書く**(synth で用紙を作り、simulatePhoto で撮影を模擬する):
  - `end_to_end_neat_sheet`: Klee One 600 で全マスに書いた用紙 → total ≥ 85
  - `stability_within_5`: 同じ用紙を seed 1..6(rotate ±10°、perspective ≤0.15、light 0.6〜1.0、noise 0.03)で撮る → 各文字の点数の最大−最小 ≤ 10(±5)
  - `scores_sheet_printed_at_95_percent`: scale 0.95 → total が 100% の場合と ±5 以内
  - `half_filled_sheet_ignores_empty`: 2回分だけ書いた行 → その2マスの平均
  - `unknown_sheet_asks_manual_selection`: IDマスを汚した写真 → `chooseSheet`。forcedSetId を渡すと `ok`
  - `missing_marker_asks_retake`
- [ ] **Step 2: 失敗を確認**
- [ ] **Step 3: 実装する**: 安定性テストが通らない場合は、Task 7/9 の config を調整する(正規化・2値化の改善を優先し、テストを緩めない)。
- [ ] **Step 4: 成功を確認**: `npx vitest run` → 全部 PASS
- [ ] **Step 5: コミット**

---

### Task 13: 画面

**Files:**
- Create: `src/main.ts`, `src/ui/router.ts`, `src/ui/profileScreen.ts`, `src/ui/homeScreen.ts`, `src/ui/printScreen.ts`, `src/ui/captureScreen.ts`, `src/ui/resultScreen.ts`, `src/ui/historyScreen.ts`, `src/ui/style.css`
- Test: `e2e/smoke.spec.ts`(Playwright)、`e2e/fixtures/neat-photo.png`(Task 12 の合成写真を書き出したもの)

**Interfaces:**
- Consumes: Task 1〜12 のすべて。`createBrowserGlyphRenderer('Klee One')`(`@font-face` で `/fonts/KleeOne-Regular-subset.ttf` を読み込み、`document.fonts.load` を待ってから使う)。
- 画面の流れ:
  - **子ども選択**「だれが れんしゅうする?」: 名前ボタン、追加、編集(名前変更・削除。削除は確認する)。1人だけなら飛ばす。最後の子を初期選択。
  - **ホーム**: セットの一覧(ひらがな/1年漢字)。各セットに「前回 ○点」を表示。「用紙をいんさつ」「さいてんする」「きろく」。
  - **印刷**: `renderSheetSvg` を表示し、`window.print()`。`@page { size: A4; margin: 0 }`。「いんさつの 大きさは 100% に してね」の案内。
  - **撮影**: `<input type="file" accept="image/*" capture="environment">` と、アルバムから選ぶボタン。読み込み中は「さいてん中…」。`retake` のときは理由ごとの文言(`markers_not_found`:「4つの ■ が ぜんぶ うつるように とってね」、`too_blurry`:「ぶれているよ。スマホを うごかさずに とってね」、`too_small`:「もう少し 近づいて とってね」)。`chooseSheet` のときはセット一覧から選ばせ、`forcedSetId` で再採点する。
  - **結果**: 合計点(大きく)、前回との差(「前回より +8点!」/ 下がったときは「つぎは がんばろう」)、文字ごとの行(お手本・切り出した字の画像4つとそれぞれの点数・文字の点数・アドバイス)。結果は履歴に保存する。ストレージが persistent=false なら「この きろくは のこりません」と小さく出す。
  - **記録**: その子のセットごとの点数の推移(新しい順の一覧と、簡単な横棒)。
- 文字の大きさは最小16px、ボタンは高さ48px以上。幅360pxで横スクロールが出ないこと。

- [ ] **Step 1: 失敗するスモークテストを書く**: `e2e/smoke.spec.ts`
  - プロフィールを2人追加 → 片方を選ぶ → ホームが出る
  - 印刷画面で `[data-role=marker]` が4つある
  - 撮影画面で `neat-photo.png` をセット → 結果画面に合計点(数字)と、8行の文字が出る
  - 記録画面に1件出る。もう一人に切り替えると0件
  - 360×740 のビューポートで `document.documentElement.scrollWidth <= 360`
- [ ] **Step 2: 失敗を確認**: `npm run build && npx playwright test --trace off` → FAIL
- [ ] **Step 3: 画面を実装する**
- [ ] **Step 4: 成功を確認**: `npx playwright test --trace off` → PASS。スクリーンショットを目で確認する(子ども選択・結果画面)
- [ ] **Step 5: コミット**

---

### Task 14: オフライン対応(PWA)と仕上げ

**Files:**
- Modify: `vite.config.ts`, `package.json`
- Create: `public/icons/*`(オリジナルのシンプルな鉛筆のアイコン), `README.md`
- Test: `e2e/offline.spec.ts`

**Interfaces:**
- vite-plugin-pwa(`registerType: 'autoUpdate'`)。precache に、ビルド成果物・フォント・OpenCV.js を含める。

- [ ] **Step 1: 失敗するテストを書く**: `e2e/offline.spec.ts`。プレビューサーバーで一度開く → service worker が有効になるのを待つ → `context.setOffline(true)` → 再読み込みしてホームが出る → 写真を採点できる
- [ ] **Step 2: 失敗を確認**
- [ ] **Step 3: 実装**: PWA 設定。README に使い方、開発コマンド、フォントのライセンス、「AI講評を足すときは `Scorer` を実装する」の説明を書く
- [ ] **Step 4: 成功を確認**: `npm test && npm run build && npx playwright test --trace off` → すべて PASS。加えて、`grep -rn "fetch(\|XMLHttpRequest\|WebSocket\|Math.random" src/` の結果が0件
- [ ] **Step 5: コミット**
