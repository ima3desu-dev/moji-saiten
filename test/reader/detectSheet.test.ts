import { detectSheet, SHEET_PX_PER_MM, SHEET_W, SHEET_H } from '../../src/reader/detectSheet';
import type { GrayImage } from '../../src/core/image';
import { MARKER_CENTERS } from '../../src/sheet/layout';
import { photo } from './fixtures';

const px = (img: GrayImage, x: number, y: number) => img.data[Math.round(y) * img.width + Math.round(x)];

/** 左上は中抜き(中心が白・周りが黒)、右下は塗りつぶし、の位置に来ているか */
function expectOriented(sheet: GrayImage) {
  expect(sheet.width).toBe(SHEET_W);
  expect(sheet.height).toBe(SHEET_H);
  const k = SHEET_PX_PER_MM;
  const tl = { x: MARKER_CENTERS.tl.x * k, y: MARKER_CENTERS.tl.y * k };
  const br = { x: MARKER_CENTERS.br.x * k, y: MARKER_CENTERS.br.y * k };
  expect(px(sheet, tl.x, tl.y)).toBeGreaterThan(150);
  const o = 3.7 * k; // 輪の部分(中心から 2.5〜5mm)
  for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o]]) expect(px(sheet, tl.x + dx, tl.y + dy)).toBeLessThan(100);
  expect(px(sheet, br.x, br.y)).toBeLessThan(100);
}

async function ok(rgba: { rgba: Uint8ClampedArray; width: number; height: number }) {
  const r = await detectSheet(rgba.rgba, rgba.width, rgba.height);
  if (!r.ok) throw new Error(`detect failed: ${r.reason}`);
  return r.sheet;
}

test('detects_straight_photo', async () => {
  expectOriented(await ok(photo()));
});

test('detects_rotated_and_perspective', async () => {
  expectOriented(await ok(photo({ rotateDeg: 12, perspective: 0.15, light: 0.6, noise: 0.04 })));
});

test('reads_upside_down_photo', async () => {
  expectOriented(await ok(photo({ rotateDeg: 180 })));
});

test('reads_landscape_photo', async () => {
  expectOriented(await ok(photo({ rotateDeg: 90, outW: 2000, outH: 1500 })));
});

test('downscales_large_input', async () => {
  expectOriented(await ok(photo({ outW: 3000, outH: 4000 })));
});

test('missing_corner_fails', async () => {
  const p = photo();
  // 右下 1/4 を机の色で塗りつぶす(マークが写っていない)
  for (let y = p.height * 0.75; y < p.height; y++)
    for (let x = p.width * 0.75; x < p.width; x++) {
      const i = (Math.floor(y) * p.width + Math.floor(x)) * 4;
      p.rgba[i] = p.rgba[i + 1] = p.rgba[i + 2] = 100;
    }
  const r = await detectSheet(p.rgba, p.width, p.height);
  expect(r).toEqual({ ok: false, reason: 'markers_not_found' });
});

test('blurry_fails', async () => {
  const p = photo({ blur: 8 });
  const r = await detectSheet(p.rgba, p.width, p.height);
  expect(r).toEqual({ ok: false, reason: 'too_blurry' });
});

test('soft_clean_photo_accepted', async () => {
  // ノイズの少ない、少しだけやわらかい写真(スマホのノイズ除去後に多い)は受け付ける
  expectOriented(await ok(photo({ blur: 2, noise: 0 })));
});

test('blurry_noisy_photo_rejected', async () => {
  // ノイズが多くても、ぼやけていれば撮り直してもらう
  const p = photo({ blur: 5, noise: 0.08 });
  const r = await detectSheet(p.rgba, p.width, p.height);
  expect(r).toEqual({ ok: false, reason: 'too_blurry' });
});

test('too_small_fails', async () => {
  const p = photo({ scale: 0.25 });
  const r = await detectSheet(p.rgba, p.width, p.height);
  expect(r).toEqual({ ok: false, reason: 'too_small' });
});
