/** 読み取り(検出・切り出し)のしきい値。採点のしきい値は src/scoring/config.ts */
export const READER_CONFIG = {
  /** 処理前に縮小する長辺(px) */
  maxInputSide: 2000,
  /** 補正後の用紙の幅がこれ未満(元写真の px)なら too_small */
  minSheetWidthPx: 600,
  /** 補正後画像のラプラシアン分散がこれ未満なら too_blurry */
  minSharpness: 60,
  /** マーク候補: 塗りつぶし率の下限(中抜きマークは約0.75) */
  markerMinFill: 0.6,
  /** マーク候補: 最大候補と比べた面積の許容比 */
  markerAreaRatio: 0.5,
  /** 背景推定: インクを消すための最大値フィルタの半径(px, 4px/mm) */
  bgMaxRadius: 6,
  /** 背景推定: ぼかし半径(px) */
  bgBlurRadius: 24,
  /** 背景で正規化したあと、これ未満をインクとする */
  inkThreshold: 175,
  /** マスの内側に取る余白(mm) */
  cellInsetMm: 1,
  /** 補助線とみなす帯の半幅(mm) */
  guideBandMm: 0.6,
  /** 補助線として消すランの最大の太さ(px) */
  guideMaxWidthPx: 3,
  /** 補助線として消すランは、すべての画素がこれ以上の明るさ(薄い線)であること */
  guideMinGray: 140,
  /** 消す小さな塊の画素数 */
  minComponentPx: 12,
  /** インク率がこれ未満なら未記入 */
  emptyInkRatio: 0.004,
} as const;
