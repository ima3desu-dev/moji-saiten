import type { CellImage } from '../reader/readSheet';

export interface CharInfo {
  char: string;
  setId: number;
  row: number;
}

/** アドバイスの種類。left/right/up/down は「寄っている向き」 */
export type AdviceKey =
  | 'bigger'
  | 'smaller'
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'taller'
  | 'wider'
  | 'shape'
  | 'wrongChar'
  | 'great';

export interface CellResult {
  empty: boolean;
  total: number;
  /** 0..50 */
  shape: number;
  /** 0..25 */
  sizePos: number;
  /** 0..25 */
  balance: number;
  advice: AdviceKey;
  wrongChar: boolean;
}

/** 採点方法。将来の AI 講評もこれを実装して差し替える */
export interface Scorer {
  id: string;
  score(cell: CellImage, model: CharInfo): Promise<CellResult>;
}
