import { createImageCompareScorer } from '../../src/scoring/imageCompareScorer';
import { binarize, boundingBox } from '../../src/core/image';
import { extractCells } from '../../src/reader/readSheet';
import { SHEET_PX_PER_MM } from '../../src/reader/detectSheet';
import { cellRect } from '../../src/sheet/layout';
import { nodeGlyphRenderer } from '../helpers/canvasNode';
import { fillSheetLines } from '../helpers/synth';

const scorer = createImageCompareScorer(nodeGlyphRenderer);
const K = SHEET_PX_PER_MM;
const cellPx = cellRect(0, 1).w * K;

/** お手本の横画の位置に、細い鉛筆の線で書いた字(一・二・三) */
async function thinHorizontal(char: string, strokes: number, widthMm: number) {
  const bb = boundingBox(binarize(nodeGlyphRenderer.render(char, cellPx), 128))!;
  const x1 = bb.x / cellPx;
  const x2 = (bb.x + bb.w) / cellPx;
  const ys = strokes === 1 ? [(bb.y + bb.h / 2) / cellPx] : [...Array(strokes).keys()].map((i) => (bb.y + 2 + (i * (bb.h - 4)) / (strokes - 1)) / cellPx);
  const set = { id: 0, name: 't', group: 'hiragana' as const, chars: [char] };
  const sheet = fillSheetLines(set, (_, a) => (a === 0 ? { lines: ys.map((y) => [x1, y, x2, y] as [number, number, number, number]), widthMm, gray: 70 } : null), K);
  const cell = extractCells(sheet, 1)[0];
  return scorer.score(cell, { char, setId: 0, row: 0 });
}

test.each([
  ['一', 1, 0.4],
  ['一', 1, 0.6],
  ['二', 2, 0.5],
  ['三', 3, 0.5],
])('thin_well_placed_strokes_score_well (%s, %smm)', async (char, n, w) => {
  const r = await thinHorizontal(char, n, w);
  expect(r.wrongChar).toBe(false);
  expect(r.advice).not.toBe('taller');
  expect(r.total).toBeGreaterThanOrEqual(80);
});
