import { detectSheet } from '../../src/reader/detectSheet';
import { extractCells } from '../../src/reader/readSheet';
import { inkCount } from '../../src/core/image';
import { getSet } from '../../src/data/sets';
import { fillSheetLines, simulatePhoto, type PencilLines } from '../helpers/synth';

const set = getSet(6)!;

async function cellsFromPhoto(w: (row: number, a: number) => PencilLines | null) {
  const p = simulatePhoto(fillSheetLines(set, w), { seed: 5, rotateDeg: 4, blur: 1, noise: 0.02, light: 0.85 });
  const r = await detectSheet(p.rgba, p.width, p.height);
  if (!r.ok) throw new Error(r.reason);
  return extractCells(r.sheet, set.chars.length);
}

const X: [number, number, number, number][] = [
  [0.2, 0.2, 0.8, 0.8],
  [0.8, 0.2, 0.2, 0.8],
];

test.each([
  [0.4, 130],
  [0.4, 150],
  [0.6, 165],
])('thin_light_pencil_through_photo_not_empty (width %smm, gray %s)', async (widthMm, gray) => {
  const cells = await cellsFromPhoto(() => ({ lines: X, widthMm, gray }));
  expect(cells.filter((c) => c.empty).length).toBe(0);
});

test('light_pencil_along_center_guide_kept', async () => {
  // 「十」: 縦線と横線が、ちょうどマス中央の補助線の上に重なる
  const ten: [number, number, number, number][] = [
    [0.5, 0.15, 0.5, 0.85],
    [0.15, 0.5, 0.85, 0.5],
  ];
  const cells = await cellsFromPhoto(() => ({ lines: ten, widthMm: 0.5, gray: 150 }));
  for (const c of cells) {
    const { width: w, data } = c.ink;
    const cx = Math.floor(w / 2);
    let rows = 0;
    let total = 0;
    for (let y = Math.floor(w * 0.25); y < Math.floor(w * 0.75); y++) {
      total++;
      let hit = 0;
      for (let x = cx - Math.round(w * 0.04); x <= cx + Math.round(w * 0.04); x++) hit |= data[y * w + x];
      rows += hit;
    }
    expect(rows / total).toBeGreaterThan(0.8);
    expect(inkCount(c.ink)).toBeGreaterThan(0);
  }
});
