import { extractCells, type CellImage } from '../../src/reader/readSheet';
import { fillSheet, type Stroke } from '../helpers/synth';
import { SHEET_PX_PER_MM } from '../../src/reader/detectSheet';
import type { CharInfo } from '../../src/scoring/types';

// 用紙は同じひな形を使う(練習マスの読み取りには、お手本の列の字は関係しない)
const TEMPLATE = { id: 0, name: 't', group: 'hiragana' as const, chars: ['あ'] };

/** お手本 model のマスに stroke を書いた、切り出し済みのマス画像 */
export function cellOf(model: string, stroke: Stroke | null): { cell: CellImage; info: CharInfo } {
  const set = TEMPLATE;
  const sheet = fillSheet(set, (_, a) => (a === 0 ? stroke : null), SHEET_PX_PER_MM);
  return { cell: extractCells(sheet, 1)[0], info: { char: model, setId: 0, row: 0 } };
}
