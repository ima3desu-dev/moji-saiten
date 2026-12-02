import { readSheetId, extractCells } from '../../src/reader/readSheet';
import { SHEET_PX_PER_MM } from '../../src/reader/detectSheet';
import { detectSheet } from '../../src/reader/detectSheet';
import { PRACTICE_SETS, getSet } from '../../src/data/sets';
import { renderSheetSvg } from '../../src/sheet/renderSheet';
import { idBitRect } from '../../src/sheet/layout';
import { inkCount } from '../../src/core/image';
import { rasterizeSvg } from '../helpers/canvasNode';
import { fillSheet, simulatePhoto } from '../helpers/synth';

const K = SHEET_PX_PER_MM;

test('reads_id_from_rendered_sheet', () => {
  for (const set of PRACTICE_SETS) expect(readSheetId(rasterizeSvg(renderSheetSvg(set), K))).toBe(set.id);
});

test('invalid_checksum_returns_null', () => {
  const set = getSet(9)!; // 001001 → bit0 が 0 のマスを塗る
  const img = rasterizeSvg(renderSheetSvg(set), K);
  const r = idBitRect(0);
  for (let y = r.y * K; y < (r.y + r.h) * K; y++)
    for (let x = r.x * K; x < (r.x + r.w) * K; x++) img.data[Math.round(y) * img.width + Math.round(x)] = 0;
  expect(readSheetId(img)).toBeNull();
});

test('blank_cells_are_empty', () => {
  const set = getSet(6)!;
  const cells = extractCells(rasterizeSvg(renderSheetSvg(set), K), set.chars.length);
  expect(cells).toHaveLength(32);
  for (const c of cells) {
    expect(c.empty).toBe(true);
    expect(inkCount(c.ink)).toBe(0);
  }
});

test('blank_photo_cells_are_empty', async () => {
  const set = getSet(6)!;
  const p = simulatePhoto(fillSheet(set, () => null), { seed: 2, rotateDeg: 7, perspective: 0.1, light: 0.65, noise: 0.04 });
  const r = await detectSheet(p.rgba, p.width, p.height);
  if (!r.ok) throw new Error(r.reason);
  expect(readSheetId(r.sheet)).toBe(6);
  const cells = extractCells(r.sheet, set.chars.length);
  expect(cells.filter((c) => !c.empty)).toEqual([]);
});

test('written_cells_not_empty', () => {
  const set = getSet(6)!;
  const sheet = fillSheet(set, (row, a) => (a < 2 ? { char: set.chars[row] } : null), K);
  const cells = extractCells(sheet, set.chars.length);
  for (const c of cells) expect(c.empty).toBe(c.attempt >= 2);
  const c = cells.find((c) => c.row === 3 && c.attempt === 1)!;
  expect(c.ink.width).toBe(c.ink.height);
});

test('light_pencil_is_not_empty', () => {
  const set = getSet(0)!;
  const sheet = fillSheet(set, (row) => ({ char: set.chars[row], gray: 150, weight: 400 }), K);
  for (const c of extractCells(sheet, set.chars.length)) expect(c.empty).toBe(false);
});

test('stroke_crossing_guide_survives', () => {
  const set = getSet(6)!; // row 0 は「一」: 横の補助線の上に重なる
  const ref = fillSheet(set, (row, a) => (row === 0 && a === 0 ? { char: '一' } : null), K);
  const cell = extractCells(ref, set.chars.length).find((c) => c.row === 0 && c.attempt === 0)!;
  const strokeArea = 0.75 * 0.75 * 112 * 112 * 0.03; // 目安: 「一」の面積はマスの数%
  expect(inkCount(cell.ink)).toBeGreaterThan(strokeArea);
  // 中央の横帯(補助線の位置)でインクが途切れていない
  const mid = Math.floor(cell.ink.height / 2);
  let row = 0;
  for (let y = mid - 3; y <= mid + 3; y++) for (let x = 0; x < cell.ink.width; x++) row += cell.ink.data[y * cell.ink.width + x];
  expect(row).toBeGreaterThan(cell.ink.width * 0.5);
});
