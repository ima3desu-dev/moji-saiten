import { nodeGlyphRenderer, rasterizeSvg } from './canvasNode';
import { fillSheet, simulatePhoto } from './synth';
import { binarize, boundingBox, crop, inkCount } from '../../src/core/image';
import { getSet } from '../../src/data/sets';
import { cellRect } from '../../src/sheet/layout';
import { renderSheetSvg } from '../../src/sheet/renderSheet';

test('glyph_has_ink_centered', () => {
  const g = nodeGlyphRenderer.render('山', 200);
  const bb = boundingBox(binarize(g, 128))!;
  expect(bb.x + bb.w / 2).toBeGreaterThan(90);
  expect(bb.x + bb.w / 2).toBeLessThan(110);
  expect(bb.y + bb.h / 2).toBeGreaterThan(90);
  expect(bb.y + bb.h / 2).toBeLessThan(110);
});

test('rasterize_svg_size', () => {
  const img = rasterizeSvg(renderSheetSvg(getSet(0)!), 4);
  expect(img.width).toBe(840);
  expect(img.height).toBe(1188);
});

test('filled_sheet_has_ink_in_practice_cells', () => {
  const set = getSet(6)!;
  const sheet = fillSheet(set, () => ({ char: '山' }), 4);
  const r = cellRect(0, 1);
  const cell = crop(sheet, { x: r.x * 4 + 6, y: r.y * 4 + 6, w: r.w * 4 - 12, h: r.h * 4 - 12 });
  expect(inkCount(binarize(cell, 128))).toBeGreaterThan(200);
});

test('photo_is_deterministic_for_seed', () => {
  const sheet = fillSheet(getSet(0)!, () => null, 2);
  const a = simulatePhoto(sheet, { seed: 3, rotateDeg: 5, noise: 0.05, outW: 400, outH: 500 });
  const b = simulatePhoto(sheet, { seed: 3, rotateDeg: 5, noise: 0.05, outW: 400, outH: 500 });
  expect(a.width).toBe(400);
  expect(Buffer.from(a.rgba).equals(Buffer.from(b.rgba))).toBe(true);
});
