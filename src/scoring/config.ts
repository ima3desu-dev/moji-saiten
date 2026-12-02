/** 採点の換算式としきい値。点数の感覚を変えたいときはここだけを直す。 */
export const DEFAULT_CONFIG = {
  /** 大きさ・バランスを測るときにそろえる線の太さ(mm) */
  featureStrokeMm: 1.0,
  /** 形の比較に使う正規化サイズ(px) */
  normSize: 64,
  /** 細線同士の chamfer 距離: shapeD0 以下で満点、shapeD1 以上で0点 */
  shapeD0: 1.2,
  shapeD1: 6.0,
  /** 形の点数がこれ未満なら「違う字かも」 */
  wrongCharShape: 15,
  /** 大きさ: |ln(書いた字/お手本)| が ln(sizeTol) で減点最大 */
  sizeTol: 1.4,
  /** 位置: 外接矩形の中心のずれ(マス幅比)が posTol で減点最大 */
  posTol: 0.15,
  /** 大きさ・位置(25点)のうち、大きさ・位置それぞれの最大減点 */
  sizeWeight: 15,
  posWeight: 10,
  /** バランス: 縦横比 |ln比| が ln(aspectTol) で減点最大 */
  aspectTol: 1.28,
  /** 縦横比を比べるとき両辺に足す長さ(マス幅に対する割合) */
  aspectPad: 0.25,
  /** バランス: 4分割のインク割合の差(L1)が quadTol で減点最大 */
  quadTol: 0.5,
  aspectWeight: 15,
  quadWeight: 10,
  /** アドバイスで形を他と比べるときの重み(形は50点満点なので半分にして比べる) */
  shapeAdviceWeight: 0.5,
  /** これ以上は「とても じょうず」 */
  greatThreshold: 90,
  /** 違う字でない限り、これを下回らない */
  floor: 30,
} as const;

export type ScoringConfig = { [K in keyof typeof DEFAULT_CONFIG]: number };
