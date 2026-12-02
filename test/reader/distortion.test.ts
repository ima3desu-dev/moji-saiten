import { detectSheet } from '../../src/reader/detectSheet';
import { extractCells } from '../../src/reader/readSheet';
import { getSet } from '../../src/data/sets';
import { fillSheet, simulatePhoto, type PhotoOpts } from '../helpers/synth';

// 実際のスマホ写真は、四隅を合わせても中ほどが少しずれる(レンズのゆがみ・紙のたわみ)。
// そのとき、マスの枠線を字として読んではいけない。
const set = getSet(0)!; // ひらがな①(最後の行が「く」)

async function blankCells(opts: Partial<PhotoOpts>) {
  const p = simulatePhoto(fillSheet(set, () => null), { seed: 7, ...opts });
  const r = await detectSheet(p.rgba, p.width, p.height);
  if (!r.ok) throw new Error(r.reason);
  return extractCells(r.sheet, set.chars.length);
}

test.each([
  ['barrel 0.03', { barrel: 0.03 }],
  ['pincushion -0.03', { barrel: -0.03 }],
  ['bend 0.006', { bend: 0.006 }],
  ['bend -0.006 + rotate', { bend: -0.006, rotateDeg: 8 }],
])('blank_cells_stay_empty_with_%s', async (_, opts) => {
  const cells = await blankCells(opts);
  const inked = cells.filter((c) => !c.empty).map((c) => `${set.chars[c.row]}#${c.attempt}`);
  expect(inked).toEqual([]);
});
