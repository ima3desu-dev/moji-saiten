import {
  createGray, binarize, otsuThreshold, boundingBox, removeSmallComponents, resize, inkCount, crop, rgbaToGray,
  type BinaryImage,
} from '../../src/core/image';

function bin(w: number, h: number, on: [number, number][]): BinaryImage {
  const data = new Uint8Array(w * h);
  for (const [x, y] of on) data[y * w + x] = 1;
  return { width: w, height: h, data };
}

test('otsu_separates_two_levels', () => {
  const img = createGray(20, 20, 220);
  for (let i = 0; i < 100; i++) img.data[i] = 30;
  const t = otsuThreshold(img);
  expect(t).toBeGreaterThan(30);
  expect(t).toBeLessThanOrEqual(220);
  expect(inkCount(binarize(img, t))).toBe(100);
});

test('bbox_of_square', () => {
  const pts: [number, number][] = [];
  for (let y = 3; y <= 7; y++) for (let x = 2; x <= 5; x++) pts.push([x, y]);
  expect(boundingBox(bin(10, 10, pts))).toEqual({ x: 2, y: 3, w: 4, h: 5 });
});

test('bbox_empty_is_null', () => {
  expect(boundingBox(bin(5, 5, []))).toBeNull();
});

test('removes_isolated_dots', () => {
  const pts: [number, number][] = [[1, 1]];
  for (let x = 5; x < 25; x++) pts.push([x, 10]);
  const out = removeSmallComponents(bin(30, 20, pts), 5);
  expect(out.data[1 * 30 + 1]).toBe(0);
  expect(inkCount(out)).toBe(20);
});

test('resize_preserves_uniform_value', () => {
  const r = resize(createGray(10, 10, 77), 23, 7);
  expect(r.width).toBe(23);
  expect(r.height).toBe(7);
  expect([...r.data].every((v) => v === 77)).toBe(true);
});

test('crop_extracts_region', () => {
  const img = createGray(10, 10, 255);
  img.data[5 * 10 + 6] = 0;
  const c = crop(img, { x: 4, y: 4, w: 4, h: 4 });
  expect(c.width).toBe(4);
  expect(c.data[1 * 4 + 2]).toBe(0);
});

test('rgba_to_gray_luma', () => {
  const rgba = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
  const g = rgbaToGray(rgba, 2, 1);
  expect([...g.data]).toEqual([255, 0]);
});
