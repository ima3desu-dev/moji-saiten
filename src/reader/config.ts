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
} as const;
