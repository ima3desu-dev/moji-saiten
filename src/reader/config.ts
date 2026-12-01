/** 読み取り(検出・切り出し)のしきい値。採点のしきい値は src/scoring/config.ts */
export const READER_CONFIG = {
  /** 処理前に縮小する長辺(px) */
  maxInputSide: 2000,
  /** 補正後の用紙の幅がこれ未満(元写真の px)なら too_small */
  minSheetWidthPx: 600,
  /** マークの縁が白から黒に変わる幅(mm, 20%→80%)がこれより広ければ too_blurry */
  maxEdgeWidthMm: 1.0,
  /** マークが見つからないとき: 入力(5x5 ガウスぼかし後)のラプラシアン分散がこれ未満なら too_blurry */
  minInputSharpness: 10,
  /** マーク候補: 塗りつぶし率の下限(中抜きマークは約0.75) */
  markerMinFill: 0.6,
  /** これ以上なら黒い正方形のマーク */
  markerSolidFill: 0.88,
  /** 4つのマークの縦横比が、用紙の配置からどれだけずれてよいか */
  pageAspectTolerance: 0.3,
  /** マーク候補: 最大候補と比べた面積の許容比 */
  markerAreaRatio: 0.5,
  /** 背景推定は 1/bgScale の解像度で行う(速さのため) */
  bgScale: 4,
  /** 背景推定: インクを消すための最大値フィルタの半径(mm) */
  bgMaxRadiusMm: 1.5,
  /** 背景推定: ぼかし半径(mm) */
  bgBlurRadiusMm: 6,
  /** インクのしきい値: マスの背景(中央値)から、max(minContrast, noiseK × ノイズ) 以上暗い画素 */
  minContrast: 28,
  noiseK: 4,
  /** しきい値の上限(これより明るい画素はインクにしない) */
  inkThresholdMax: 228,
  /** マスの内側に取る余白(mm) */
  cellInsetMm: 1,
  /** これより小さな塊(mm²)は、補助線の点やごみとして消す */
  minComponentMm2: 0.3,
  /** インク率がこれ未満なら未記入 */
  emptyInkRatio: 0.004,
} as const;
