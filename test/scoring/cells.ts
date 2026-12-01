import { extractCells, type CellImage } from '../../src/reader/readSheet';
import { fillSheet, type Stroke } from '../helpers/synth';
import { SHEET_PX_PER_MM } from '../../src/reader/detectSheet';
import type { CharInfo } from '../../src/scoring/types';

/** お手本 model のマスに stroke を書いた、切り出し済みのマス画像 */
export function cellOf(model: string, stroke: Stroke | null): { cell: CellImage; info: CharInfo } {
  const set = { id: 0, name: 't', chars: [model] };
  const sheet = fillSheet(set, (_, a) => (a === 0 ? stroke : null), SHEET_PX_PER_MM);
  return { cell: extractCells(sheet, 1)[0], info: { char: model, setId: 0, row: 0 } };
}
