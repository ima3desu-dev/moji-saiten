import type { GrayImage } from '../core/image';
import { getSet } from '../data/sets';
import { detectSheet, type DetectFailure } from '../reader/detectSheet';
import { extractCells, readSheetId, type CellImage } from '../reader/readSheet';
import { aggregate, type SheetResult } from '../scoring/aggregate';
import type { Scorer } from '../scoring/types';

export type GradeOutcome =
  | { kind: 'ok'; result: SheetResult; cells: CellImage[] }
  | { kind: 'retake'; reason: DetectFailure }
  /** 用紙IDが読めない、またはセットが存在しない。forcedSetId を付けて呼び直す */
  | { kind: 'chooseSheet'; sheet: GrayImage };

/** 写真 → 採点結果。画像はこの端末の中だけで処理する */
export async function gradePhoto(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  scorer: Scorer,
  forcedSetId?: number,
): Promise<GradeOutcome> {
  const det = await detectSheet(rgba, w, h);
  if (!det.ok) return { kind: 'retake', reason: det.reason };
  const setId = forcedSetId ?? readSheetId(det.sheet);
  const set = setId == null ? undefined : getSet(setId);
  if (!set) return { kind: 'chooseSheet', sheet: det.sheet };
  const cells = extractCells(det.sheet, set.chars.length);
  const results = [];
  for (const cell of cells) {
    results.push({ row: cell.row, result: await scorer.score(cell, { char: set.chars[cell.row], setId: set.id, row: cell.row }) });
  }
  return { kind: 'ok', result: aggregate(set.id, set.chars, results, scorer.id), cells };
}
