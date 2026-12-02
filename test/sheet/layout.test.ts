import { cellRect, idBitRect, GRID, ID_BITS, MARKER_CENTERS, PAGE } from '../../src/sheet/layout';
import type { Rect } from '../../src/core/image';

const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('cells_inside_markers_and_not_overlapping', () => {
  const cells: Rect[] = [];
  for (let r = 0; r < GRID.rows; r++) for (let c = 0; c < GRID.cols; c++) cells.push(cellRect(r, c));
  for (const c of cells) {
    expect(c.x).toBeGreaterThan(MARKER_CENTERS.tl.x);
    expect(c.y).toBeGreaterThan(MARKER_CENTERS.tl.y);
    expect(c.x + c.w).toBeLessThan(MARKER_CENTERS.br.x);
    expect(c.y + c.h).toBeLessThan(MARKER_CENTERS.br.y);
  }
  for (let i = 0; i < cells.length; i++)
    for (let j = i + 1; j < cells.length; j++) expect(overlaps(cells[i], cells[j])).toBe(false);
});

test('grid_below_id_strip', () => {
  expect(cellRect(0, 0).y).toBeGreaterThan(ID_BITS.y + ID_BITS.size);
});

test('grid_centered_horizontally', () => {
  const left = cellRect(0, 0).x;
  const right = cellRect(0, GRID.cols - 1).x + GRID.cell;
  expect(left + right).toBeCloseTo(PAGE.w, 5);
});

test('id_bits_between_top_markers', () => {
  for (let i = 0; i < ID_BITS.count; i++) {
    const r = idBitRect(i);
    expect(r.x).toBeGreaterThan(MARKER_CENTERS.tl.x + 5);
    expect(r.x + r.w).toBeLessThan(MARKER_CENTERS.tr.x - 5);
  }
});
