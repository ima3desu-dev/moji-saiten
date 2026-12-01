import { computeFeatures, normalizeToBox, skeletonize, chamferDistance } from '../../src/scoring/features';
import { createBinary, boundingBox, type BinaryImage } from '../../src/core/image';

function rect(b: BinaryImage, x0: number, y0: number, w: number, h: number) {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) b.data[y * b.width + x] = 1;
  return b;
}

test('identical_chamfer_zero', () => {
  const a = rect(createBinary(40, 40), 10, 5, 2, 30);
  expect(chamferDistance(a, a)).toBe(0);
});

test('shifted_line_chamfer_equals_shift', () => {
  const a = rect(createBinary(40, 40), 10, 5, 1, 30);
  const b = rect(createBinary(40, 40), 13, 5, 1, 30);
  expect(chamferDistance(a, b)).toBeCloseTo(3, 0);
});

test('chamfer_with_empty_is_large', () => {
  const a = rect(createBinary(40, 40), 10, 5, 1, 30);
  expect(chamferDistance(a, createBinary(40, 40))).toBeGreaterThan(20);
});

test('skeleton_of_thick_line_is_thin', () => {
  const s = skeletonize(rect(createBinary(50, 50), 10, 20, 30, 7));
  for (let x = 14; x < 36; x++) {
    let n = 0;
    for (let y = 0; y < 50; y++) n += s.data[y * 50 + x];
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(2);
  }
});

test('quadrant_ink_sums_to_one', () => {
  const f = computeFeatures(rect(rect(createBinary(40, 40), 5, 5, 10, 10), 20, 25, 8, 8))!;
  const q = f.quadrantInk;
  expect(q[0] + q[1] + q[2] + q[3]).toBeCloseTo(1, 5);
  expect(q[0]).toBeGreaterThan(q[3]);
});

test('features_basic', () => {
  const f = computeFeatures(rect(createBinary(100, 100), 20, 30, 40, 20))!;
  expect(f.bbox).toEqual({ x: 20, y: 30, w: 40, h: 20 });
  expect(f.cellSize).toBe(100);
  expect(f.centroid.x).toBeCloseTo(39.5, 1);
  expect(f.aspect).toBeCloseTo(2, 5);
  expect(computeFeatures(createBinary(10, 10))).toBeNull();
});

test('normalize_centers_content', () => {
  const n = normalizeToBox(rect(createBinary(100, 100), 70, 10, 20, 40), 64);
  expect(n.width).toBe(64);
  const bb = boundingBox(n)!;
  expect(bb.h).toBeGreaterThanOrEqual(62);
  expect(Math.abs(bb.x + bb.w / 2 - 32)).toBeLessThanOrEqual(1.5);
});

import { projectToBox } from '../../src/scoring/features';
test('project_keeps_thin_lines_and_applies_aspect', () => {
  const b = rect(createBinary(120, 120), 10, 50, 100, 1); // 細い横線
  const p = projectToBox(b, { x: 10, y: 40, w: 100, h: 20 }, 64, 1); // 正方形に引き伸ばす
  let n = 0;
  for (let x = 0; x < 64; x++) n += p.data[32 * 64 + x] | p.data[33 * 64 + x] | p.data[31 * 64 + x];
  expect(n).toBe(64);
});

import { dilate } from '../../src/scoring/features';
test('dilate_grows_by_radius', () => {
  const b = createBinary(20, 20);
  b.data[10 * 20 + 10] = 1;
  const d = dilate(b, 2);
  expect(boundingBox(d)).toEqual({ x: 8, y: 8, w: 5, h: 5 });
});
